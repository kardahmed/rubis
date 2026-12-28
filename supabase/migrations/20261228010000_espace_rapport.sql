-- Le rapport téléchargé depuis l'espace (maquettes validées par Ahmad le 27/12/2026) : le même PDF que celui de la fiche,
-- pour un particulier, une entreprise (une société de son groupe, ou toutes) et une agence (un de ses clients, depuis sa
-- page). L'espace lit déjà les budgets et les campagnes ; cette fonction rend ce qu'il ne lit pas : les campagnes de Meta
-- rattachées sans bon de commande, et l'analyse validée de la période. Seul le texte validé sort, jamais le brouillon.

begin;

-- Pour un client : les sociétés de son groupe (celle demandée, ou toutes si p_societe est vide). Pour une agence (son
-- propriétaire, ou le project manager du client) : le client demandé, s'il y a droit. Rien d'autre.
-- L'analyse : celle qui couvre la période, comme dans la fiche (même premier jour, dernier jour au plus tard celui de la
-- période). Sans p_au : la dernière analyse validée, quelle que soit sa période (la recommandation de sa page Ads, et
-- « Demander ce budget »).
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
      select jsonb_build_object('id', a.id, 'du', a.du, 'au', a.au, 'valide_le', a.valide_le, 'texte', a.texte)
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

-- La ligne de total d'un rapport téléchargé depuis l'espace (et du tableau de l'espace) : comme espace_ensembles_de, les
-- campagnes Meta et TikTok parmi celles demandées, pour que le serveur (clé secrète) lise chez Meta et chez TikTok leurs
-- personnes touchées sans doublon. Pour toute personne d'un espace : un client (les sociétés de son groupe), le propriétaire
-- d'une agence (ses clients) ou un project manager (les siens). Avec, en plus, les campagnes de Meta rattachées sans bon de
-- commande à ces sociétés (« p_meta » : leurs numéros chez Meta). « p_user » : la personne connectée, que le serveur a lue
-- dans sa session. Jamais appelée par un compte : le serveur seulement.
create or replace function public.espace_ensembles(p_user uuid, p_campagnes uuid[], p_meta text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $f$
  with q as (
    select e.client_id, null::uuid as membre_id, a.type
    from public.espaces e
    join public.clients a on a.id = e.client_id
    where e.user_id = p_user
    union all
    select m.agence_id, m.id, 'agence' from public.espace_membres m where m.user_id = p_user
  ),
  soc as (
    select g.id
    from q cross join lateral public.societes_du_groupe(q.client_id) as g(id)
    where q.type <> 'agence' and q.membre_id is null
    union
    select c.id
    from q
    join public.clients c on c.agence_id = q.client_id and (q.membre_id is null or c.pm_id = q.membre_id)
    where q.type = 'agence'
  ),
  k as (
    select k.user_id, k.meta_campagne_id, k.meta_publiee_le, k.meta_envoyee_le, k.tiktok_campagne_id
    from public.campagnes k
    join public.budgets b on b.id = k.budget_id
    where k.id = any (coalesce(p_campagnes, '{}'::uuid[])) and b.client_id in (select id from soc)
  ),
  m as (
    select m.user_id, m.id, m.compte_id, m.debut, m.fin
    from k
    join public.meta_campagnes m on m.user_id = k.user_id and m.id = k.meta_campagne_id
    where k.meta_publiee_le is not null or k.meta_envoyee_le is null
    union
    select m.user_id, m.id, m.compte_id, m.debut, m.fin
    from public.meta_clients r
    join public.meta_campagnes m on m.id = r.meta_campagne_id and m.user_id = r.user_id
    where r.meta_campagne_id = any (coalesce(p_meta, '{}'::text[])) and r.client_id in (select id from soc)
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
revoke all on function public.espace_ensembles(uuid, uuid[], text[]) from public, anon, authenticated;
grant execute on function public.espace_ensembles(uuid, uuid[], text[]) to service_role;

-- Les pages « Votre audience » et « Vos créatifs » du rapport (propositions validées par Ahmad le 27/12/2026) : comme « Qui
-- répond le mieux » (qui_repond), mais pour les budgets du rapport et sa période, jour par jour (« p_du » vide : depuis le
-- début). Seulement les budgets que la personne connectée a le droit de lire : moi, le client et son groupe, son agence.
-- En plus : le nombre de campagnes qui comptent le résultat, et le classement des pubs par ce résultat (les 15 premières).
-- Que des nombres de résultats : aucun coût, aucun compte pub.
create or replace function public.rapport_audience(p_budgets uuid[], p_du date, p_au date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select x.id from public.budgets x
    where x.id = any (p_budgets) and public.resultats_qui(x.id) is not null
  ),
  camp as (
    select distinct k.user_id, k.meta_campagne_id as id
    from public.campagnes k
    join b on b.id = k.budget_id
    where public.campagne_sur_meta(k.id)
  ),
  j as (
    select j.user_id, j.ad_id, j.campagne_id, j.resultats, j.resultat_type
    from camp c
    join public.meta_jours j on j.user_id = c.user_id and j.campagne_id = c.id
    where (p_du is null or j.jour >= p_du) and j.jour <= p_au and coalesce(j.resultats, 0) > 0
  ),
  -- Ce que les campagnes comptent, comme qui_repond : d'abord appeler, écrire, laisser ses coordonnées, acheter ; puis
  -- visiter ; puis réagir ou regarder. La couverture et les impressions ne comptent pas.
  totaux as (
    select j.resultat_type, sum(j.resultats) as n,
      case
        when j.resultat_type ~ '(click_to_call|messaging|lead|purchase|registration|custom|app_install|add_to_cart|checkout|payment_info)' then 1
        when j.resultat_type ~ '(link_click|landing_page_view|profile_visit|view_content|search)' then 2
        else 3
      end as rang
    from j
    where j.resultat_type not in ('', 'reach', 'impressions', 'mixed')
    group by j.resultat_type
  ),
  quoi as (select resultat_type from totaux order by rang, n desc, resultat_type limit 1),
  age_genre as (
    select r.cle, sum(r.resultats) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'age_genre' and (p_du is null or r.jour >= p_du) and r.jour <= p_au
      and coalesce(r.resultats, 0) > 0 and r.resultat_type = (select resultat_type from quoi)
    group by r.cle
  ),
  regions as (
    select r.cle, sum(r.resultats) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'region' and (p_du is null or r.jour >= p_du) and r.jour <= p_au
      and coalesce(r.resultats, 0) > 0 and r.resultat_type = (select resultat_type from quoi)
    group by r.cle
  ),
  regions_clics as (
    select r.cle, sum(r.clics) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'region' and (p_du is null or r.jour >= p_du) and r.jour <= p_au
      and r.clics > 0 and r.resultat_type = (select resultat_type from quoi)
    group by r.cle
  ),
  heures as (
    select h.heure, sum(h.resultats) as n
    from camp c join public.meta_heures h on h.user_id = c.user_id and h.campagne_id = c.id
    where (p_du is null or h.jour >= p_du) and h.jour <= p_au
      and coalesce(h.resultats, 0) > 0 and h.resultat_type = (select resultat_type from quoi)
    group by h.heure
  ),
  pubs as (
    select j.user_id, j.ad_id as id, sum(j.resultats) as n
    from j
    where j.resultat_type = (select resultat_type from quoi)
    group by j.user_id, j.ad_id
  ),
  premieres as (select * from pubs order by n desc, id limit 15)
  select case when not exists (select 1 from b) then null else jsonb_build_object(
    'resultat_type', coalesce((select resultat_type from quoi), ''),
    'genres', (select count(*) from totaux),
    'total', coalesce((select round(sum(n)) from pubs), 0),
    'campagnes', (select count(distinct j.campagne_id) from j where j.resultat_type = (select resultat_type from quoi)),
    'age_genre', coalesce((select jsonb_agg(jsonb_build_array(cle, round(n)) order by n desc) from age_genre), '[]'::jsonb),
    'regions', coalesce((select jsonb_agg(jsonb_build_array(cle, round(n)) order by n desc) from regions), '[]'::jsonb),
    'regions_clics', coalesce((select jsonb_agg(jsonb_build_array(cle, n) order by n desc, cle) from regions_clics), '[]'::jsonb),
    'heures', coalesce((select jsonb_agg(jsonb_build_array(heure, round(n)) order by heure) from heures), '[]'::jsonb),
    'pubs', (select count(*) from pubs),
    'pubs_total', coalesce((select round(sum(n)) from pubs), 0),
    'meilleur', null,
    'classement', coalesce((
      select jsonb_agg(jsonb_build_object('nom', coalesce(a.nom, ''), 'genre', coalesce(a.genre, ''), 'largeur', a.largeur, 'hauteur', a.hauteur, 'resultats', round(p.n)) order by p.n desc, p.id)
      from premieres p
      left join public.meta_ads a on a.user_id = p.user_id and a.id = p.id
    ), '[]'::jsonb)
  ) end;
$$;
revoke all on function public.rapport_audience(uuid[], date, date) from public, anon;
grant execute on function public.rapport_audience(uuid[], date, date) to authenticated;

-- Les notifications de son espace (maquette validée le 21/12/2026), avec l'analyse validée de ses campagnes en plus. Le reste
-- est repris tel quel de la migration 20261221120000.
create or replace function public.espace_evenements_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with groupe as (
    select g.id from public.societes_du_groupe(p_client) as g(id)
  ),
  compte as (
    select e.user_id, (coalesce(e.connecte_le, e.invite_le) at time zone 'Africa/Algiers')::date as depuis
    from public.espaces e
    where e.client_id in (select id from groupe)
    order by e.invite_le
    limit 1
  ),
  ev as (
    select 'brief:' || m.id as cle, 'livrable' as genre, m.brief_publie_le as le, m.brief_publie_le as arrivee,
      'Brief'::text as titre, m.nom as detail, null::text as societe, null::numeric as montant, '/espace/projets/' || m.id as lien
    from public.missions m
    where m.client_id in (select id from groupe) and m.brief_publie_le is not null
    union all
    select 'page:' || pg.id, 'livrable', pg.publiee_le, pg.publiee_le, pg.titre, m.nom, null, null, '/espace/projets/' || m.id
    from public.mission_pages pg join public.missions m on m.id = pg.mission_id
    where m.client_id in (select id from groupe) and pg.publiee_le is not null
    union all
    select 'facture:' || f.id, 'facture', f.date, greatest(f.date, (f.created_at at time zone 'Africa/Algiers')::date),
      f.numero, null, s.nom, f.total, '/espace/factures'
    from public.factures_vue f join public.clients s on s.id = f.client_id
    where f.client_id in (select id from groupe) and f.statut = 'validee'
    union all
    select 'paiement:' || p.id, 'paiement', p.date, greatest(p.date, (p.created_at at time zone 'Africa/Algiers')::date),
      f.numero, null, s.nom, p.montant, '/espace/factures'
    from public.paiements p
    join public.factures f on f.id = p.facture_id
    join public.clients s on s.id = f.client_id
    where f.client_id in (select id from groupe) and f.statut = 'validee' and p.cheque_statut is distinct from 'rejete'
    union all
    -- Un abonnement à renouveler : dans les 30 jours de son échéance.
    select 'abonnement:' || a.id || ':' || a.echeance, 'abonnement', a.echeance - 30, a.echeance - 30,
      coalesce((select string_agg(x.nom, ', ' order by x.position) from public.abonnement_elements x where x.abonnement_id = a.id), ''),
      null, s.nom, null, '/espace/abonnements'
    from public.abonnements a join public.clients s on s.id = a.client_id
    where a.client_id in (select id from groupe) and a.echeance - 30 <= (now() at time zone 'Africa/Algiers')::date
    union all
    -- Les résultats d'une campagne terminée, à la fin de sa diffusion.
    select 'resultats:' || k.id, 'resultats', coalesce(k.arretee_le, k.fin), coalesce(k.arretee_le, k.fin),
      k.objectif, k.plateforme, s.nom, public.campagne_resultat(k.id), '/espace/ads'
    from public.campagnes k
    join public.budgets b on b.id = k.budget_id
    join public.clients s on s.id = b.client_id
    where b.client_id in (select id from groupe) and k.etat = 'terminee' and coalesce(k.arretee_le, k.fin) is not null
    union all
    -- L'analyse de ses campagnes, quand je la valide (proposition validée par Ahmad le 27/12/2026) : sa recommandation est sur
    -- sa page Ads, et l'analyse dans son rapport. « titre » et « detail » : la période de l'analyse (premier et dernier jour).
    select 'analyse:' || a.id, 'analyse', (a.valide_le at time zone 'Africa/Algiers')::date, (a.valide_le at time zone 'Africa/Algiers')::date,
      coalesce(a.du::text, ''), a.au::text, s.nom, null, '/espace/ads'
    from public.rapport_analyses a
    join public.clients s on s.id = a.client_id and s.user_id = a.user_id
    where a.client_id in (select id from groupe) and a.texte is not null and a.valide_le is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'cle', x.cle, 'genre', x.genre, 'le', x.le, 'titre', x.titre, 'detail', x.detail, 'societe', x.societe,
    'montant', x.montant, 'lien', x.lien,
    'nouvelle', coalesce(x.arrivee >= c.depuis and not exists (
      select 1 from public.notifications_lues l where l.user_id = c.user_id and l.cle = x.cle
    ), false)
  ) order by x.le desc, x.cle), '[]'::jsonb)
  from (select * from ev order by le desc, cle limit 200) x
  left join compte c on true;
$$;
revoke all on function public.espace_evenements_de(uuid) from public, anon, authenticated;

commit;
