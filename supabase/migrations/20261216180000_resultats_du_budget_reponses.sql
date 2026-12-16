-- Résultats réels (ligne 8) : ce que Meta compte, quand un budget mélange des campagnes. Vu le 16/12/2026 sur de vraies
-- campagnes (bon de commande 202523412 : deux campagnes d'appels et une de notoriété) : chaque mois comptait trois genres
-- de résultat (appels, vues de 2 secondes, ThruPlays), donc la colonne « Résultats Meta » restait vide. Comme pour
-- « Qui répond le mieux » : une réponse d'abord, pour tout le budget, et la même d'un mois à l'autre.
create or replace function public.resultats_du_budget(p_budget uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with qui as (select public.resultats_qui(p_budget) as q),
  b as (
    select x.id, x.budget,
      case when x.part_pct is not null and x.taux is not null and x.transaction_pct is not null and x.taux > 0
        then round(round(x.budget * x.part_pct / 100) / (round(x.taux * (100 + x.transaction_pct)) / 100), 2) end as dollars
    from public.budgets x, qui where x.id = p_budget and qui.q is not null
  ),
  camp as (
    select k.id, k.user_id, k.meta_campagne_id, k.debut, public.campagne_sur_meta(k.id) as sur_meta
    from public.campagnes k join b on b.id = k.budget_id
  ),
  -- Les campagnes suivies chez Meta : la dépense de chaque jour en dollars, au taux de son jour.
  meta as (
    select date_trunc('month', j.jour)::date as mois,
      sum(case when m.devise = 'USD' then j.depense else j.depense * coalesce(p.valeur_dollar, t.valeur_dollar, 0) end) as dollars,
      sum(j.resultats) as resultats,
      j.resultat_type
    from camp c
    join public.meta_jours j on j.user_id = c.user_id and j.campagne_id = c.meta_campagne_id
    join public.meta_comptes m on m.user_id = j.user_id and m.id = j.compte_id
    left join lateral (
      select y.valeur_dollar from public.meta_taux_periodes y
      where y.user_id = j.user_id and y.devise = m.devise and y.depuis <= j.jour order by y.depuis desc limit 1
    ) p on true
    left join lateral (
      select x.valeur_dollar from public.meta_taux x where x.devise = m.devise and x.jour <= j.jour order by x.jour desc limit 1
    ) t on true
    where c.sur_meta
    group by 1, j.resultat_type
  ),
  -- Les autres : leurs ads importées, au mois de leur dernier import.
  importes as (
    select date_trunc('month', coalesce(x.resultats_au, c.debut, current_date))::date as mois, sum(x.depense_usd) as dollars, sum(x.resultat)::numeric as resultats, ''::text as resultat_type
    from camp c
    join public.adsets a on a.campagne_id = c.id
    join public.ads x on x.adset_id = a.id
    where not c.sur_meta
    group by 1
  ),
  depenses as (
    select mois, sum(dollars) as dollars from (select mois, dollars from meta union all select mois, dollars from importes) u group by mois
  ),
  -- Ce que Meta compte, pour tout le budget : un seul genre de résultat se dit, plusieurs ne s'additionnent pas. Une
  -- réponse d'abord (appels, conversations, prospects, achats, inscriptions : rang 1), puis une visite (rang 2), puis une
  -- interaction ou une vue (rang 3) ; la couverture et les impressions ne se disent pas. Les résultats importés à la
  -- main n'ont pas de genre : ils se disent quand Meta ne compte rien d'autre (rang 4).
  genres as (
    select resultat_type, sum(resultats) as n,
      case
        when resultat_type = '' then 4
        when resultat_type ~ '(click_to_call|messaging|lead|purchase|registration|custom|app_install|add_to_cart|checkout|payment_info)' then 1
        when resultat_type ~ '(link_click|landing_page_view|profile_visit|view_content|search)' then 2
        else 3
      end as rang
    from (select resultats, resultat_type from meta union all select resultats, resultat_type from importes) u
    where coalesce(resultats, 0) > 0 and resultat_type not in ('reach', 'impressions', 'mixed')
    group by resultat_type
  ),
  quoi as (select resultat_type from genres order by rang, n desc, resultat_type limit 1),
  comptes as (
    select mois, sum(resultats) as resultats
    from (select mois, resultats, resultat_type from meta union all select mois, resultats, resultat_type from importes) u
    where coalesce(resultats, 0) > 0 and resultat_type = (select resultat_type from quoi)
    group by mois
  ),
  mois as (
    select mois from depenses where dollars > 0
    union select mois from comptes
    union select r.mois from public.resultats_reels r join b on b.id = r.budget_id
  ),
  cumul as (
    select m.mois, coalesce(d.dollars, 0) as dollars, sum(coalesce(d.dollars, 0)) over (order by m.mois) as jusquici
    from mois m left join depenses d on d.mois = m.mois
  ),
  lignes as (
    select c.mois, c.dollars,
      case when b.dollars > 0
        then least(b.budget, round(b.budget * c.jusquici / b.dollars)) - least(b.budget, round(b.budget * (c.jusquici - c.dollars) / b.dollars))
        else 0 end as consomme
    from cumul c, b
  )
  select case when (select q from qui) is null then null else jsonb_build_object(
    'qui', (select q from qui),
    'budget', (select budget from b),
    'mois', coalesce((
      select jsonb_agg(jsonb_build_object(
        'mois', l.mois,
        'dollars', case when (select q from qui) = 'moi' then round(l.dollars, 2) end,
        'consomme', l.consomme,
        'resultats', round(k.resultats),
        'resultat_type', case when k.resultats is not null then coalesce((select resultat_type from quoi), '') else '' end,
        'rendez_vous', r.rendez_vous,
        'ventes', r.ventes,
        'chiffre_affaires', r.chiffre_affaires,
        'saisi_par', r.saisi_par,
        'saisi_le', r.saisi_le
      ) order by l.mois desc)
      from lignes l
      left join comptes k on k.mois = l.mois
      left join public.resultats_reels r on r.budget_id = p_budget and r.mois = l.mois
    ), '[]'::jsonb)
  ) end;
$$;
revoke execute on function public.resultats_du_budget(uuid) from public, anon;
grant execute on function public.resultats_du_budget(uuid) to authenticated;
