-- Rythme des budgets (ligne 6, maquette validée le 15/12/2026) : pour chaque budget ouvert, ce qu'il a dépensé,
-- et la dépense de chaque jour des 60 derniers, en dollars au taux de chaque jour (mon taux de la période, sinon
-- celui du marché), comme partout dans Rubis. Rubis en tire la date où le budget sera fini.

-- L'alerte de fin de budget : combien de jours avant la fin prévue (réglable dans Mes informations).
alter table public.profil add column if not exists alerte_budget_jours integer not null default 7 check (alerte_budget_jours between 1 and 90);

-- « p_user » : à donner avec la clé du serveur (le point du matin, par e-mail) ; inutile avec la session.
create or replace function public.rythme_budgets(p_jour date, p_user uuid default null)
returns table (budget_id uuid, depense numeric, sept numeric, jours jsonb)
language sql
stable
security invoker
set search_path = ''
as $$
  with ouverts as (
    select b.id from public.budgets b where b.etat = 'ouvert' and (p_user is null or b.user_id = p_user)
  ),
  camp as (
    select k.id, k.budget_id, k.user_id, k.meta_campagne_id,
      (k.meta_campagne_id is not null and (k.meta_publiee_le is not null or k.meta_envoyee_le is null)) as suivie
    from public.campagnes k
    join ouverts o on o.id = k.budget_id
  ),
  -- Le dépensé d'une campagne : celui de Meta quand elle y est suivie, sinon le total de ses ads importées.
  totaux as (
    select c.budget_id,
      sum(case when c.suivie
        then coalesce((select round(sum(d.dollars), 2) from public.meta_dollars_ads d where d.user_id = c.user_id and d.campagne_id = c.meta_campagne_id), 0)
        else coalesce((select sum(x.depense_usd) from public.adsets a join public.ads x on x.adset_id = a.id where a.campagne_id = c.id), 0)
      end) as depense
    from camp c
    group by c.budget_id
  ),
  parjour as (
    select c.budget_id, j.jour,
      sum(case when m.devise = 'USD' then j.depense else j.depense * coalesce(p.valeur_dollar, t.valeur_dollar, 0) end) as dollars
    from camp c
    join public.meta_jours j on j.user_id = c.user_id and j.campagne_id = c.meta_campagne_id and j.jour >= p_jour - 60 and j.jour <= p_jour
    join public.meta_comptes m on m.user_id = j.user_id and m.id = j.compte_id
    left join lateral (
      select y.valeur_dollar from public.meta_taux_periodes y
      where y.user_id = j.user_id and y.devise = m.devise and y.depuis <= j.jour order by y.depuis desc limit 1
    ) p on true
    left join lateral (
      select x.valeur_dollar from public.meta_taux x where x.devise = m.devise and x.jour <= j.jour order by x.jour desc limit 1
    ) t on true
    where c.suivie
    group by c.budget_id, j.jour
  )
  select
    o.id,
    coalesce((select t.depense from totaux t where t.budget_id = o.id), 0),
    -- Les 7 derniers jours entiers : aujourd'hui, pas fini, ne compte pas.
    coalesce((select sum(pj.dollars) from parjour pj where pj.budget_id = o.id and pj.jour >= p_jour - 7 and pj.jour < p_jour), 0),
    coalesce((select jsonb_agg(jsonb_build_array(pj.jour, round(pj.dollars, 2)) order by pj.jour) from parjour pj where pj.budget_id = o.id and pj.dollars > 0), '[]'::jsonb)
  from ouverts o;
$$;

revoke execute on function public.rythme_budgets(date, uuid) from public, anon;
grant execute on function public.rythme_budgets(date, uuid) to authenticated, service_role;
