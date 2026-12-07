-- Mes taux à moi, par période : « 1 roupie = 0,012 $ depuis le 01/06/2026 ». Une période court jusqu'à la suivante.
-- Ils passent avant le taux du marché ; un jour qu'aucune de mes périodes ne couvre garde le taux du marché de son jour.
create table if not exists public.meta_taux_periodes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  devise text not null check (devise ~ '^[A-Z]{3}$'),
  depuis date not null,
  valeur_dollar numeric(24, 12) not null check (valeur_dollar > 0),
  cree_le timestamptz not null default now(),
  primary key (user_id, devise, depuis)
);
alter table public.meta_taux_periodes enable row level security;
drop policy if exists "proprietaire" on public.meta_taux_periodes;
create policy "proprietaire" on public.meta_taux_periodes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.meta_taux_periodes;
create policy "sauf_clients" on public.meta_taux_periodes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.meta_taux_periodes from anon, authenticated;
grant select, insert, delete on table public.meta_taux_periodes to authenticated;
grant all on table public.meta_taux_periodes to service_role;

-- La dépense de chaque pub, en dollars : chaque jour à mon taux de sa période, sinon au taux du marché de son jour.
create or replace view public.meta_dollars_ads with (security_invoker = true) as
select
  j.user_id,
  j.compte_id,
  j.campagne_id,
  j.adset_id,
  j.ad_id,
  sum(j.depense) as depense,
  sum(case when c.devise = 'USD' then j.depense else j.depense * coalesce(p.valeur_dollar, t.valeur_dollar) end) as dollars,
  count(*) filter (where c.devise <> 'USD' and p.valeur_dollar is null and t.valeur_dollar is null and j.depense > 0) as jours_sans_taux
from public.meta_jours j
join public.meta_comptes c on c.user_id = j.user_id and c.id = j.compte_id
left join lateral (
  select y.valeur_dollar from public.meta_taux_periodes y
  where y.user_id = j.user_id and y.devise = c.devise and y.depuis <= j.jour order by y.depuis desc limit 1
) p on true
left join lateral (
  select x.valeur_dollar from public.meta_taux x where x.devise = c.devise and x.jour <= j.jour order by x.jour desc limit 1
) t on true
group by j.user_id, j.compte_id, j.campagne_id, j.adset_id, j.ad_id;
grant select on public.meta_dollars_ads to authenticated, service_role;
