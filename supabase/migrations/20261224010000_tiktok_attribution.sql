-- Media buying, onglet TikTok (maquette validée le 24/12/2026) : attribuer une campagne créée directement chez TikTok,
-- comme chez Meta. À un bon de commande, elle entre dans son plan (colonne campagnes.tiktok_campagne_id, déjà là).
-- Ces deux tables gardent les deux autres choix.

-- À moi (interne) : comptée en dépense, jamais facturée. Elle sort des « Non attribuées ».
create table if not exists public.tiktok_internes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tiktok_campagne_id text not null check (tiktok_campagne_id ~ '^[0-9]{1,32}$'),
  cree_le timestamptz not null default now(),
  primary key (user_id, tiktok_campagne_id)
);
alter table public.tiktok_internes enable row level security;
drop policy if exists "proprietaire" on public.tiktok_internes;
create policy "proprietaire" on public.tiktok_internes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.tiktok_internes;
create policy "sauf_clients" on public.tiktok_internes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.tiktok_internes from anon, authenticated;
grant select, insert, update, delete on table public.tiktok_internes to authenticated;
grant select, insert, update, delete on table public.tiktok_internes to service_role;

-- Rattachée à un client, sans bon de commande : chez lui, sans montant ni plan, et rien ne change chez TikTok.
create table if not exists public.tiktok_clients (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tiktok_campagne_id text not null check (tiktok_campagne_id ~ '^[0-9]{1,32}$'),
  client_id uuid not null references public.clients (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (user_id, tiktok_campagne_id)
);
create index if not exists tiktok_clients_client on public.tiktok_clients (client_id);
alter table public.tiktok_clients enable row level security;
drop policy if exists "proprietaire" on public.tiktok_clients;
create policy "proprietaire" on public.tiktok_clients for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
  );
drop policy if exists "sauf_clients" on public.tiktok_clients;
create policy "sauf_clients" on public.tiktok_clients as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.tiktok_clients from anon, authenticated;
grant select, insert, update, delete on table public.tiktok_clients to authenticated;
grant select, insert, update, delete on table public.tiktok_clients to service_role;
