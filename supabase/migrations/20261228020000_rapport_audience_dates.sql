-- Rapport, page « Vos créatifs » (proposition faite à Ahmad le 28/12/2026, après la migration 20261228010000) : chaque pub du
-- classement avec les jours où elle a dépensé dans la période, pour écrire une pub au nom de note (« ERREUR », « TEST »…) par
-- son format et ses dates, comme dans l'analyse. Le reste de la fonction est repris tel quel.

begin;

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
  premieres as (select * from pubs order by n desc, id limit 15),
  -- Les jours où chacune de ces pubs a dépensé dans la période : une pub au nom de note (« ERREUR », « TEST ») se désigne par
  -- son format et ses dates, comme dans l'analyse.
  dates as (
    select p.user_id, p.id, min(x.jour) as du, max(x.jour) as au
    from premieres p
    join public.meta_jours x on x.user_id = p.user_id and x.ad_id = p.id
    where x.depense > 0 and (p_du is null or x.jour >= p_du) and x.jour <= p_au
    group by p.user_id, p.id
  )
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
      select jsonb_agg(jsonb_build_object('nom', coalesce(a.nom, ''), 'genre', coalesce(a.genre, ''), 'largeur', a.largeur, 'hauteur', a.hauteur, 'resultats', round(p.n), 'du', d.du, 'au', d.au) order by p.n desc, p.id)
      from premieres p
      left join public.meta_ads a on a.user_id = p.user_id and a.id = p.id
      left join dates d on d.user_id = p.user_id and d.id = p.id
    ), '[]'::jsonb)
  ) end;
$$;
revoke all on function public.rapport_audience(uuid[], date, date) from public, anon;
grant execute on function public.rapport_audience(uuid[], date, date) to authenticated;

commit;
