-- « Qui répond le mieux » (ligne 9) : les wilayas en part des clics. Vu le 16/12/2026 dans les données : par wilaya,
-- Meta ne donne de résultats que pour la couverture, les interactions et les clics ; rien pour les appels (740 lignes,
-- 0 résultat), les conversations ni les prospects. Le bloc « Wilayas » de la maquette restait donc caché. Proposé à
-- Ahmad le 16/12/2026 (« la suite ») : quand Meta ne donne pas les résultats par wilaya, le bloc dit la part des clics.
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
  -- Ce que les campagnes comptent. « Répondre », c'est d'abord appeler, écrire, laisser ses coordonnées, acheter (rang 1) ;
  -- puis visiter le site ou le profil (rang 2) ; puis réagir ou regarder (rang 3). Être touché par la pub n'est pas
  -- répondre : la couverture et les impressions ne comptent pas. Un seul genre de résultat se partage, plusieurs ne se
  -- mélangent pas : le mieux placé, puis le plus nombreux.
  totaux as (
    select t.resultat_type, sum(t.resultats) as n,
      case
        when t.resultat_type ~ '(click_to_call|messaging|lead|purchase|registration|custom|app_install|add_to_cart|checkout|payment_info)' then 1
        when t.resultat_type ~ '(link_click|landing_page_view|profile_visit|view_content|search)' then 2
        else 3
      end as rang
    from camp c join public.meta_totaux t on t.user_id = c.user_id and t.niveau = 'campagne' and t.id = c.id
    where coalesce(t.resultats, 0) > 0 and t.resultat_type not in ('', 'reach', 'impressions', 'mixed')
    group by t.resultat_type
  ),
  quoi as (select resultat_type from totaux order by rang, n desc, resultat_type limit 1),
  age_genre as (
    select r.cle, sum(r.resultats) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'age_genre' and coalesce(r.resultats, 0) > 0 and r.resultat_type = (select resultat_type from quoi)
    group by r.cle
  ),
  regions as (
    select r.cle, sum(r.resultats) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'region' and coalesce(r.resultats, 0) > 0 and r.resultat_type = (select resultat_type from quoi)
    group by r.cle
  ),
  -- Meta ne donne ni les appels, ni les conversations, ni les prospects par wilaya (seulement la couverture, les
  -- interactions et les clics). Pour ces campagnes, le bloc « Wilayas » dit la part des clics (tous les clics), et le dit :
  -- ceux des campagnes qui comptent ce résultat, pas ceux d'une campagne de notoriété du même budget.
  regions_clics as (
    select r.cle, sum(r.clics) as n
    from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
    where r.genre = 'region' and r.clics > 0 and r.resultat_type = (select resultat_type from quoi)
    group by r.cle
  ),
  heures as (
    select h.heure, sum(h.resultats) as n
    from camp c join public.meta_heures h on h.user_id = c.user_id and h.campagne_id = c.id
    where coalesce(h.resultats, 0) > 0 and h.resultat_type = (select resultat_type from quoi)
    group by h.heure
  ),
  pubs as (
    select a.user_id, a.id, a.nom, a.genre, a.vignette, a.largeur, a.hauteur, t.resultats as n
    from camp c
    join public.meta_ads a on a.user_id = c.user_id and a.campagne_id = c.id
    join public.meta_totaux t on t.user_id = a.user_id and t.niveau = 'ad' and t.id = a.id
    where coalesce(t.resultats, 0) > 0 and t.resultat_type = (select resultat_type from quoi)
  ),
  meilleure as (select * from pubs order by n desc, id limit 1),
  -- Où cette pub a répondu (Facebook, Instagram…), d'après la lecture pub par pub : ses résultats et ses impressions
  -- par plateforme. Vide tant que cette lecture n'a pas rempli le passé de la pub.
  plateformes as (
    select split_part(r.cle, '|', 1) as nom,
      sum(case when r.resultat_type = (select resultat_type from quoi) then coalesce(r.resultats, 0) else 0 end) as n,
      sum(r.impressions) as vues
    from meilleure m
    join public.meta_repartitions_ads r on r.user_id = m.user_id and r.ad_id = m.id and r.genre = 'emplacement'
    group by split_part(r.cle, '|', 1)
  )
  select case when (select q from qui) is null then null else jsonb_build_object(
    'resultat_type', coalesce((select resultat_type from quoi), ''),
    'genres', (select count(*) from totaux),
    'total', coalesce((select round(n) from totaux order by rang, n desc, resultat_type limit 1), 0),
    'age_genre', coalesce((select jsonb_agg(jsonb_build_array(cle, round(n)) order by n desc) from age_genre), '[]'::jsonb),
    'regions', coalesce((select jsonb_agg(jsonb_build_array(cle, round(n)) order by n desc) from regions), '[]'::jsonb),
    'regions_clics', coalesce((select jsonb_agg(jsonb_build_array(cle, n) order by n desc, cle) from regions_clics), '[]'::jsonb),
    'heures', coalesce((select jsonb_agg(jsonb_build_array(heure, round(n)) order by heure) from heures), '[]'::jsonb),
    'pubs', (select count(*) from pubs),
    'pubs_total', coalesce((select round(sum(n)) from pubs), 0),
    'meilleur', (
      select jsonb_build_object('nom', m.nom, 'genre', m.genre, 'vignette', m.vignette, 'largeur', m.largeur, 'hauteur', m.hauteur, 'resultats', round(m.n),
        'plateformes', coalesce((select jsonb_agg(jsonb_build_array(p.nom, round(p.n), p.vues) order by p.n desc, p.vues desc, p.nom) from plateformes p), '[]'::jsonb))
      from meilleure m
    )
  ) end;
$$;
revoke execute on function public.qui_repond(uuid) from public, anon;
grant execute on function public.qui_repond(uuid) to authenticated;
