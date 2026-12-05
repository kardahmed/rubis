-- LLC (partie 3, maquette du 05/12/2026) : sa deuxième entreprise, gérée dans Rubis mais à part de l'auto-entreprise.
-- Lot 1 : ses informations (ce qui va sur ses factures) et ses clients, hors d'Algérie, payés en dollars ou en euros.
-- Ses tables sont à part : rien de la LLC n'entre dans le chiffre d'affaires, le plafond, la fiscalité ni les numéros
-- de l'auto-entreprise.

-- Les informations de la LLC : une ligne par personne. L'EIN et les coordonnées bancaires, il les tape lui-même.
create table if not exists public.llc (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nom text not null default '' check (char_length(nom) <= 160),
  pays text not null default '' check (char_length(pays) <= 80),
  adresse text not null default '' check (char_length(adresse) <= 240),
  email text not null default '' check (char_length(email) <= 160),
  telephone text not null default '' check (char_length(telephone) <= 40),
  ein text not null default '' check (char_length(ein) <= 40),
  -- Ce qui va sur les factures payées par virement, selon leur devise.
  virement_usd text not null default '' check (char_length(virement_usd) <= 600),
  virement_eur text not null default '' check (char_length(virement_eur) <= 600),
  updated_at timestamptz not null default now()
);

alter table public.llc enable row level security;
drop policy if exists "proprietaire" on public.llc;
create policy "proprietaire" on public.llc for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc;
create policy "sauf_clients" on public.llc as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc from anon, authenticated;
grant select, insert, update on table public.llc to authenticated;

-- Les clients de la LLC : leur pays, leur devise et leur façon de payer par défaut.
create table if not exists public.llc_clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 160),
  pays text not null default '' check (char_length(pays) <= 80),
  adresse text not null default '' check (char_length(adresse) <= 240),
  email text not null default '' check (char_length(email) <= 160),
  numero_fiscal text not null default '' check (char_length(numero_fiscal) <= 60),
  devise text not null default 'USD' check (devise in ('USD', 'EUR')),
  paiement text not null default 'stripe' check (paiement in ('stripe', 'virement')),
  created_at timestamptz not null default now()
);
create index if not exists llc_clients_user on public.llc_clients (user_id, nom);

alter table public.llc_clients enable row level security;
drop policy if exists "proprietaire" on public.llc_clients;
create policy "proprietaire" on public.llc_clients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_clients;
create policy "sauf_clients" on public.llc_clients as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_clients from anon, authenticated;
grant select, insert, update, delete on table public.llc_clients to authenticated;
