-- Rapport client enrichi (ligne 9, maquette validée le 15/12/2026) : « Qui répond le mieux », pour un budget.
-- L'âge et le genre, les wilayas, les heures et le meilleur créatif, en nombres de résultats seulement : aucun coût,
-- aucun compte pub, aucune marge. La même lecture pour moi (le bilan) et pour le client (son espace, page Ads) :
-- la fonction resultats_qui dit qui a le droit.
create or replace function public.qui_repond(p_budget uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with qui as (select public.resultats_qui(p_budget) as q),
  camp as (
    select k.user_id, k.meta_campagne_id as id
    from public.campagnes k, qui
    where k.budget_id = p_budget and qui.q is not null and public.campagne_sur_meta(k.id)
  ),
  -- Ce que les campagnes comptent : un seul genre de résultat se partage ; plusieurs ne se mélangent pas.
  totaux as (
    select t.resultat_type, sum(t.resultats) as n
    from camp c join public.meta_totaux t on t.user_id = c.user_id and t.niveau = 'campagne' and t.id = c.id
    where coalesce(t.resultats, 0) > 0 and t.resultat_type <> ''
    group by t.resultat_type
  ),
  genre as (select resultat_type from totaux order by n desc limit 1),
  age_genre as (
    select r.cle, sum(r.resultats) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'age_genre' and coalesce(r.resultats, 0) > 0 and r.resultat_type = (select resultat_type from genre)
    group by r.cle
  ),
  regions as (
    select r.cle, sum(r.resultats) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'region' and coalesce(r.resultats, 0) > 0 and r.resultat_type = (select resultat_type from genre)
    group by r.cle
  ),
  heures as (
    select h.heure, sum(h.resultats) as n
    from camp c join public.meta_heures h on h.user_id = c.user_id and h.campagne_id = c.id
    where coalesce(h.resultats, 0) > 0 and h.resultat_type = (select resultat_type from genre)
    group by h.heure
  ),
  pubs as (
    select a.nom, a.genre, a.vignette, a.largeur, a.hauteur, t.resultats as n
    from camp c
    join public.meta_ads a on a.user_id = c.user_id and a.campagne_id = c.id
    join public.meta_totaux t on t.user_id = a.user_id and t.niveau = 'ad' and t.id = a.id
    where coalesce(t.resultats, 0) > 0 and t.resultat_type = (select resultat_type from genre)
  )
  select case when (select q from qui) is null then null else jsonb_build_object(
    'resultat_type', coalesce((select resultat_type from genre), ''),
    'genres', (select count(*) from totaux),
    'total', coalesce((select round(n) from totaux order by n desc limit 1), 0),
    'age_genre', coalesce((select jsonb_agg(jsonb_build_array(cle, round(n)) order by n desc) from age_genre), '[]'::jsonb),
    'regions', coalesce((select jsonb_agg(jsonb_build_array(cle, round(n)) order by n desc) from regions), '[]'::jsonb),
    'heures', coalesce((select jsonb_agg(jsonb_build_array(heure, round(n)) order by heure) from heures), '[]'::jsonb),
    'pubs', (select count(*) from pubs),
    'pubs_total', coalesce((select round(sum(n)) from pubs), 0),
    'meilleur', (select jsonb_build_object('nom', nom, 'genre', genre, 'vignette', vignette, 'largeur', largeur, 'hauteur', hauteur, 'resultats', round(n)) from pubs order by n desc limit 1)
  ) end;
$$;
revoke execute on function public.qui_repond(uuid) from public, anon;
grant execute on function public.qui_repond(uuid) to authenticated;
