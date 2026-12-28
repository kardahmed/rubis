-- Le rapport téléchargé depuis l'espace (maquettes validées par Ahmad le 27/12/2026) : le même PDF que celui de la fiche,
-- pour un particulier, une entreprise (une société de son groupe, ou toutes) et une agence (un de ses clients, depuis sa
-- page). L'espace lit déjà les budgets et les campagnes ; cette fonction rend ce qu'il ne lit pas : les campagnes de Meta
-- rattachées sans bon de commande, et l'analyse validée de la période. Seul le texte validé sort, jamais le brouillon.

begin;

-- Pour un client : les sociétés de son groupe (celle demandée, ou toutes si p_societe est vide). Pour une agence (son
-- propriétaire, ou le project manager du client) : le client demandé, s'il y a droit. Rien d'autre.
-- L'analyse : celle qui couvre la période, comme dans la fiche (même premier jour, dernier jour au plus tard celui de la
-- période). Sans p_au : la dernière analyse validée, quelle que soit sa période.
create or replace function public.espace_rapport(p_societe uuid, p_du date, p_au date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select x.client_id, x.membre_id, a.type
    from (select * from public.espace_qui() limit 1) x
    join public.clients a on a.id = x.client_id
  ),
  s as (
    select c.id, c.nom, c.user_id
    from q
    join public.clients c on c.id in (select public.societes_du_groupe(q.client_id))
    where q.type <> 'agence' and q.membre_id is null and (p_societe is null or c.id = p_societe)
    union
    select c.id, c.nom, c.user_id
    from q
    join public.clients c on c.id = public.espace_client_agence(p_societe)
    where q.type = 'agence'
  )
  select jsonb_build_object('societes', coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'nom', s.nom,
    'rattachees', public.rapport_rattachees_de(s.id),
    'analyse', (
      select jsonb_build_object('du', a.du, 'au', a.au, 'valide_le', a.valide_le, 'texte', a.texte)
      from public.rapport_analyses a
      where a.client_id = s.id
        and a.user_id = s.user_id
        and a.texte is not null
        and (p_au is null or (a.du is not distinct from p_du and a.au <= p_au))
      order by a.au desc, a.valide_le desc
      limit 1
    )
  ) order by s.nom), '[]'::jsonb))
  from s;
$$;
revoke all on function public.espace_rapport(uuid, date, date) from public, anon;
grant execute on function public.espace_rapport(uuid, date, date) to authenticated;

-- La ligne de total du rapport d'une agence (et de la page de son client) : comme espace_ensembles_de pour un client, les
-- campagnes Meta et TikTok de ses clients parmi celles demandées (un project manager : ses clients seulement), pour que le
-- serveur (clé secrète) lise chez Meta et chez TikTok leurs personnes touchées sans doublon. « p_user » : la personne
-- connectée, que le serveur a lue dans sa session. Jamais appelée par un compte : le serveur seulement.
create or replace function public.espace_ensembles_agence(p_user uuid, p_campagnes uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $f$
  with q as (
    select e.client_id as agence_id, null::uuid as membre_id
    from public.espaces e
    join public.clients a on a.id = e.client_id and a.type = 'agence'
    where e.user_id = p_user
    union all
    select m.agence_id, m.id from public.espace_membres m where m.user_id = p_user
  ),
  k as (
    select k.user_id, k.meta_campagne_id, k.meta_publiee_le, k.meta_envoyee_le, k.tiktok_campagne_id
    from public.campagnes k
    join public.budgets b on b.id = k.budget_id
    join public.clients c on c.id = b.client_id
    join q on c.agence_id = q.agence_id and (q.membre_id is null or c.pm_id = q.membre_id)
    where k.id = any (p_campagnes)
  ),
  m as (
    select distinct m.user_id, m.id, m.compte_id, m.debut, m.fin
    from k
    join public.meta_campagnes m on m.user_id = k.user_id and m.id = k.meta_campagne_id
    where k.meta_publiee_le is not null or k.meta_envoyee_le is null
  ),
  t as (
    select distinct t.user_id, t.id, t.compte_id
    from k
    join public.tiktok_campagnes t on t.user_id = k.user_id and t.id = k.tiktok_campagne_id
  )
  select jsonb_build_object(
    'meta', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'id', m.id, 'compte_id', m.compte_id, 'debut', m.debut, 'fin', m.fin)) from m), '[]'::jsonb),
    'tiktok', coalesce((select jsonb_agg(jsonb_build_object('user_id', t.user_id, 'id', t.id, 'compte_id', t.compte_id)) from t), '[]'::jsonb),
    'tiktok_du', (select min(j.jour) from public.tiktok_jours j join t on j.user_id = t.user_id and j.campagne_id = t.id),
    'tiktok_au', (select max(j.jour) from public.tiktok_jours j join t on j.user_id = t.user_id and j.campagne_id = t.id)
  )
  where p_user is not null;
$f$;
revoke all on function public.espace_ensembles_agence(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.espace_ensembles_agence(uuid, uuid[]) to service_role;

commit;
