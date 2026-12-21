-- Carte animée de la page Ads de l'espace client (maquette validée le 21/12/2026) : elle remplace « Répartition du budget ».
-- 1. Un espace de groupe (migration 20261221120000) lit « Qui répond le mieux » et la carte de chaque société du groupe.
-- 2. Le ciblage des campagnes d'un budget, pour la carte : zones, âges, genres, plateformes, appareils, horaires.
-- 3. La part des affichages par emplacement (Fil Facebook, Reels Instagram…), sur Meta.
-- Ni coût, ni compte pub, ni nom ou identifiant d'audience : la carte ne montre que ce que le client peut voir.
-- À appliquer après 20261221120000_espace_groupe (elle crée societes_du_groupe).
begin;

-- 1. Qui lit un budget : moi ; le client dans son espace, pour toutes les sociétés de son groupe ; l'agence, pour ses clients.
create or replace function public.resultats_qui(p_budget uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not (select public.est_client()) and b.user_id = (select auth.uid()) then 'moi'
    when (select public.est_client()) and exists (
      select 1 from public.espaces e
      where e.user_id = (select auth.uid())
        and (b.client_id in (select public.societes_du_groupe(e.client_id))
          or exists (select 1 from public.clients c where c.id = b.client_id and c.agence_id = e.client_id))
    ) then 'client'
  end
  from public.budgets b
  where b.id = p_budget and b.etat in ('ouvert', 'termine');
$$;
revoke execute on function public.resultats_qui(uuid) from public, anon, authenticated;

-- Une liste JSON, ou une liste vide quand la valeur n'en est pas une : le ciblage de Meta varie d'un ad set à l'autre.
create or replace function public.carte_liste(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end;
$$;
revoke execute on function public.carte_liste(jsonb) from public, anon, authenticated;

-- 2 et 3. Pour chaque campagne lancée du budget : sa plateforme, sa zone écrite dans Rubis, et, suivie sur Meta, le ciblage de
-- chacun de ses ad sets. Puis les affichages par emplacement de ses campagnes suivies sur Meta.
create or replace function public.carte_ciblage(p_budget uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with qui as (select public.resultats_qui(p_budget) as q),
  camp as (
    select k.id, k.user_id, k.plateforme, k.zone, k.meta_campagne_id, public.campagne_sur_meta(k.id) as sur_meta
    from public.campagnes k, qui
    where k.budget_id = p_budget and qui.q is not null and k.etat <> 'alancer'
  ),
  ensembles as (
    select c.id as campagne, a.id as adset, a.ciblage as t, a.horaires
    from camp c join public.meta_adsets a on a.user_id = c.user_id and a.campagne_id = c.meta_campagne_id
    where c.sur_meta
  ),
  emplacements as (
    select r.cle, sum(r.impressions) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.meta_campagne_id
    where c.sur_meta and r.genre = 'emplacement' and r.impressions > 0
    group by r.cle
  )
  select case when (select q from qui) is null then null else jsonb_build_object(
    'campagnes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'plateforme', c.plateforme,
        'zone', c.zone,
        'sur_meta', c.sur_meta,
        'ensembles', coalesce((
          select jsonb_agg(jsonb_build_object(
            'pays', public.carte_liste(e.t -> 'geo_locations' -> 'countries'),
            'regions', (
              select coalesce(jsonb_agg(x ->> 'name'), '[]'::jsonb)
              from jsonb_array_elements(public.carte_liste(e.t -> 'geo_locations' -> 'regions')) x
            ),
            'villes', (
              select coalesce(jsonb_agg(jsonb_build_object('nom', x ->> 'name', 'region', x ->> 'region', 'pays', x ->> 'country', 'rayon', x -> 'radius', 'unite', x ->> 'distance_unit')), '[]'::jsonb)
              from jsonb_array_elements(public.carte_liste(e.t -> 'geo_locations' -> 'cities')) x
            ),
            'lieux', public.carte_liste(e.t -> 'geo_locations' -> 'location_types'),
            'age_min', e.t -> 'age_min',
            'age_max', e.t -> 'age_max',
            'genres', public.carte_liste(e.t -> 'genders'),
            'interets', jsonb_array_length(public.carte_liste(e.t -> 'interests')) > 0
              or exists (
                select 1 from jsonb_array_elements(public.carte_liste(e.t -> 'flexible_spec')) f
                where jsonb_array_length(public.carte_liste(f -> 'interests')) > 0
              ),
            'audiences', jsonb_array_length(public.carte_liste(e.t -> 'custom_audiences')) > 0,
            'advantage', (e.t -> 'targeting_automation' ->> 'advantage_audience') = '1',
            'plateformes', case when jsonb_typeof(e.t -> 'effective_publisher_platforms') = 'array'
              then e.t -> 'effective_publisher_platforms' else public.carte_liste(e.t -> 'publisher_platforms') end,
            'appareils', case when jsonb_typeof(e.t -> 'effective_device_platforms') = 'array'
              then e.t -> 'effective_device_platforms' else public.carte_liste(e.t -> 'device_platforms') end,
            'horaires', jsonb_array_length(public.carte_liste(e.horaires)) > 0
          ) order by e.adset)
          from ensembles e where e.campagne = c.id
        ), '[]'::jsonb)
      ) order by c.id)
      from camp c
    ), '[]'::jsonb),
    'emplacements', coalesce((select jsonb_agg(jsonb_build_array(cle, n) order by n desc, cle) from emplacements), '[]'::jsonb)
  ) end;
$$;
revoke execute on function public.carte_ciblage(uuid) from public, anon;
grant execute on function public.carte_ciblage(uuid) to authenticated;

commit;
