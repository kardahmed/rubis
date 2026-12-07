-- Le taux du marché de chaque devise, jour par jour : ce que vaut une unité en dollars ce jour-là.
-- Rubis le va chercher tout seul ; un jour enregistré ne se réécrit pas. Les mêmes taux pour tout le monde.
create table if not exists public.meta_taux (
  devise text not null check (devise ~ '^[A-Z]{3}$'),
  jour date not null,
  valeur_dollar numeric(24, 12) not null check (valeur_dollar > 0),
  source text not null default 'marche',
  lu_le timestamptz not null default now(),
  primary key (devise, jour)
);
alter table public.meta_taux enable row level security;
drop policy if exists "lecture" on public.meta_taux;
create policy "lecture" on public.meta_taux for select to authenticated using (true);
grant select on public.meta_taux to authenticated;
grant all on public.meta_taux to service_role;

-- La dépense de chaque pub, en dollars : chaque jour au taux de son jour (ou du dernier jour connu avant lui).
-- « jours_sans_taux » : des jours dépensés qu'aucun taux ne couvre encore.
create or replace view public.meta_dollars_ads with (security_invoker = true) as
select
  j.user_id,
  j.compte_id,
  j.campagne_id,
  j.adset_id,
  j.ad_id,
  sum(j.depense) as depense,
  sum(case when c.devise = 'USD' then j.depense else j.depense * t.valeur_dollar end) as dollars,
  count(*) filter (where c.devise <> 'USD' and t.valeur_dollar is null and j.depense > 0) as jours_sans_taux
from public.meta_jours j
join public.meta_comptes c on c.user_id = j.user_id and c.id = j.compte_id
left join lateral (
  select x.valeur_dollar from public.meta_taux x where x.devise = c.devise and x.jour <= j.jour order by x.jour desc limit 1
) t on true
group by j.user_id, j.compte_id, j.campagne_id, j.adset_id, j.ad_id;
grant select on public.meta_dollars_ads to authenticated, service_role;

-- La valeur saisie à la main (une seule pour tout le passé) laisse la place aux taux du jour.
alter table public.meta_comptes drop constraint if exists meta_comptes_valeur_dollar_positive;
alter table public.meta_comptes drop column if exists valeur_dollar;
