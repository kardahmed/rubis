-- « Vos résultats » en onglets (maquette validée le 24/12/2026) : à côté des objectifs, un onglet par plateforme avec toutes
-- les campagnes lancées du budget (personnes touchées sans doublon, impressions, vidéos vues, interactions).
-- 1. Dans l'espace client, une campagne reliée à TikTok rend aussi ce que seul TikTok compte, chaque mesure suivant un
--    indicateur que je montre au client : ses vues de 6 secondes suivent ThruPlays (la vidéo vue de TikTok), ses abonnés
--    gagnés suivent « J'aime la Page » (le compte suivi), ses visites du profil suivent « Clics (tous) ».
-- 2. espace_ensembles_de : depuis l'espace d'un client, sa session ne lit pas mes tables. Le serveur (clé secrète) lit les
--    campagnes Meta et TikTok de son groupe, parmi celles demandées, pour lire chez Meta et chez TikTok leurs personnes
--    touchées sans doublon, comme dans ma vue client. Seulement pour le serveur, jamais pour un compte.
begin;

do $$
declare
  f constant regprocedure := 'public.espace_ads_societe(uuid)'::regprocedure;
  def text;
  ancre constant text := $a$'partages', case when p.partages then coalesce(t.partages, 0) end
          ))
          from public.tiktok_totaux t cross join permis p$a$;
  ajout constant text := $a$'partages', case when p.partages then coalesce(t.partages, 0) end,
            -- Ce que seul TikTok compte (migration 20261224020000), chacun suivant un indicateur montré au client.
            'vues_6s', case when p.thruplays then coalesce(t.vues_6s, 0) end,
            'abonnes', case when p.jaime_page then coalesce(t.abonnes, 0) end,
            'visites_profil', case when p.clics then coalesce(t.visites_profil, 0) end
          ))
          from public.tiktok_totaux t cross join permis p$a$;
begin
  def := pg_get_functiondef(f);
  if position('''vues_6s''' in def) > 0 then
    raise exception 'espace_ads_societe rend déjà les vues de 6 secondes de TikTok';
  end if;
  if (length(def) - length(replace(def, ancre, ''))) / length(ancre) <> 1 then
    raise exception 'espace_ads_societe : la fin des mesures de TikTok n''est pas celle attendue';
  end if;
  if position(' as thruplays,' in def) = 0 or position(' as jaime_page' in def) = 0 or position(' as clics,' in def) = 0 then
    raise exception 'espace_ads_societe : un indicateur attendu manque';
  end if;
  def := replace(def, ancre, ajout);
  execute def;
end;
$$;

-- Les campagnes Meta et TikTok d'un groupe, parmi celles demandées. Une campagne envoyée à Meta par Rubis ne compte qu'une
-- fois publiée (comme la ligne de total de mon tableau). TikTok : la période où ces campagnes ont des chiffres dans Rubis.
create or replace function public.espace_ensembles_de(p_client uuid, p_campagnes uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $f$
  with k as (
    select k.user_id, k.meta_campagne_id, k.meta_publiee_le, k.meta_envoyee_le, k.tiktok_campagne_id
    from public.campagnes k
    join public.budgets b on b.id = k.budget_id
    where k.id = any (p_campagnes)
      and b.client_id in (select public.societes_du_groupe(p_client))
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
  where p_client is not null;
$f$;
revoke all on function public.espace_ensembles_de(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.espace_ensembles_de(uuid, uuid[]) to service_role;

commit;
