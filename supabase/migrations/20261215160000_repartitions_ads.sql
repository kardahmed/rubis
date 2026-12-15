-- Répartitions au niveau de chaque pub (validé le 15/12/2026, Media buying « comme Meta ») :
-- âge et genre, emplacement, région, et deux nouvelles sortes, pays et appareil.
-- Une ligne par pub, par jour, par sorte de répartition et par valeur. La table des ad sets (meta_repartitions) reste lue comme avant.
create table if not exists public.meta_repartitions_ads (
  user_id uuid not null references auth.users (id) on delete cascade,
  ad_id text not null,
  jour date not null,
  genre text not null check (genre in ('age_genre', 'emplacement', 'region', 'pays', 'appareil')),
  cle text not null,
  compte_id text not null,
  campagne_id text not null default '',
  adset_id text not null default '',
  depense numeric(18, 4) not null default 0,
  impressions bigint not null default 0,
  clics bigint not null default 0,
  clics_lien bigint not null default 0,
  resultats numeric(18, 4),
  resultat_type text not null default '',
  actions jsonb not null default '{}',
  lu_le timestamptz not null default now(),
  primary key (user_id, ad_id, jour, genre, cle)
);
create index if not exists meta_repartitions_ads_campagne on public.meta_repartitions_ads (user_id, campagne_id, genre, jour);
create index if not exists meta_repartitions_ads_adset on public.meta_repartitions_ads (user_id, adset_id, genre, jour);

alter table public.meta_repartitions_ads enable row level security;
drop policy if exists "proprietaire" on public.meta_repartitions_ads;
create policy "proprietaire" on public.meta_repartitions_ads for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.meta_repartitions_ads;
create policy "sauf_clients" on public.meta_repartitions_ads as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.meta_repartitions_ads from anon, authenticated;
grant select on table public.meta_repartitions_ads to authenticated;
grant select, insert, update, delete on table public.meta_repartitions_ads to service_role;

-- L'avancement de cette lecture, compte par compte, comme pour les autres.
alter table public.meta_comptes
  add column if not exists repartitions_ads_lues_le timestamptz,
  add column if not exists repartitions_ads_jusqua date,
  add column if not exists repartitions_ads_fini boolean not null default false;
