-- Étape 4 de la connexion TikTok : une campagne du plan envoyée à TikTok par Rubis, comme à Meta. Elle y est créée
-- en brouillon (éteinte), avec ses ad sets (des « ad groups » chez TikTok) et ses pubs ; Rubis garde leurs identifiants.
-- Une campagne envoyée ne se renvoie pas. Tout s'ajoute : rien d'existant ne change.

alter table public.campagnes add column if not exists tiktok_envoyee_le timestamptz;
alter table public.campagnes add column if not exists tiktok_publiee_le timestamptz;
-- Le compte TikTok au nom duquel les pubs parlent (une « identité » chez TikTok), choisi à l'envoi.
alter table public.campagnes add column if not exists tiktok_identite text;
alter table public.campagnes add column if not exists tiktok_identite_genre text;
alter table public.campagnes add column if not exists tiktok_identite_bc text;
alter table public.campagnes drop constraint if exists campagnes_tiktok_identite_forme;
alter table public.campagnes add constraint campagnes_tiktok_identite_forme check (
  (tiktok_identite is null or tiktok_identite ~ '^[A-Za-z0-9_.:-]{1,128}$')
  and (tiktok_identite_genre is null or tiktok_identite_genre in ('CUSTOMIZED_USER', 'TT_USER', 'BC_AUTH_TT', 'AUTH_CODE'))
  and (tiktok_identite_bc is null or tiktok_identite_bc ~ '^[0-9]{1,32}$')
);

-- L'ad group créé chez TikTok pour chaque ad set du plan, et la pub créée pour chaque ad.
alter table public.adsets add column if not exists tiktok_adgroup_id text;
alter table public.adsets drop constraint if exists adsets_tiktok_adgroup_forme;
alter table public.adsets add constraint adsets_tiktok_adgroup_forme check (tiktok_adgroup_id is null or tiktok_adgroup_id ~ '^[0-9]{1,32}$');
create unique index if not exists adsets_tiktok_adgroup on public.adsets (tiktok_adgroup_id) where tiktok_adgroup_id is not null;

alter table public.ads add column if not exists tiktok_ad_id text;
alter table public.ads drop constraint if exists ads_tiktok_ad_forme;
alter table public.ads add constraint ads_tiktok_ad_forme check (tiktok_ad_id is null or tiktok_ad_id ~ '^[0-9]{1,32}$');
create unique index if not exists ads_tiktok_ad on public.ads (tiktok_ad_id) where tiktok_ad_id is not null;

-- Les comptes TikTok choisis à l'envoi, rattachés au client pour qui ils ont servi : la fois suivante, ceux de ce client
-- se proposent d'abord, comme les pages Facebook. Ceux d'un autre client ne se proposent pas.
create table if not exists public.tiktok_identites (
  user_id uuid not null references auth.users (id) on delete cascade,
  compte_id text not null check (compte_id ~ '^[0-9]{1,32}$'),
  id text not null check (id ~ '^[A-Za-z0-9_.:-]{1,128}$'),
  genre text not null check (genre in ('CUSTOMIZED_USER', 'TT_USER', 'BC_AUTH_TT', 'AUTH_CODE')),
  nom text not null default '' check (char_length(nom) <= 200),
  photo text not null default '' check (char_length(photo) <= 2000),
  bc_id text not null default '' check (bc_id = '' or bc_id ~ '^[0-9]{1,32}$'),
  client_id uuid references public.clients (id) on delete set null,
  vue_le timestamptz not null default now(),
  primary key (user_id, compte_id, id)
);
alter table public.tiktok_identites enable row level security;
drop policy if exists "proprietaire" on public.tiktok_identites;
create policy "proprietaire" on public.tiktok_identites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.tiktok_identites;
create policy "sauf_clients" on public.tiktok_identites as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.tiktok_identites from anon, authenticated;
grant select, insert, update, delete on table public.tiktok_identites to authenticated;
grant select, insert, update, delete on table public.tiktok_identites to service_role;
