-- Google Drive (décidé le 07/12/2026) : Rubis se connecte à MON Drive. Chaque client a son dossier, partagé avec lui seul ;
-- il téléverse ses créatifs depuis Rubis, et Rubis les relit sans que rien ne soit rendu public.

-- La connexion : quel compte Google, et le dossier « Clients Rubis » où vont les dossiers des clients.
create table if not exists public.google_connexions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  nom text not null default '',
  connecte_le timestamptz not null default now(),
  dossier_parent_id text check (dossier_parent_id is null or dossier_parent_id ~ '^[A-Za-z0-9_-]{10,}$'),
  -- Le dernier problème rencontré avec Google, dit en clair (jamais de clé).
  erreur text not null default '',
  erreur_le timestamptz
);
alter table public.google_connexions enable row level security;
drop policy if exists "proprietaire" on public.google_connexions;
create policy "proprietaire" on public.google_connexions for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.google_connexions;
create policy "sauf_clients" on public.google_connexions as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.google_connexions from anon, authenticated;
grant select on table public.google_connexions to authenticated;
grant select, insert, update, delete on table public.google_connexions to service_role;

-- Le jeton de Google, écrit chiffré. Aucune règle : seul le serveur l'ouvre.
create table if not exists public.google_jetons (
  user_id uuid primary key references auth.users (id) on delete cascade,
  jeton text not null check (jeton <> ''),
  cree_le timestamptz not null default now()
);
alter table public.google_jetons enable row level security;
revoke all on table public.google_jetons from anon, authenticated;
grant select, insert, update, delete on table public.google_jetons to service_role;

-- Le dossier Drive du client, et avec quel email il est partagé.
alter table public.clients
  add column if not exists drive_dossier_id text check (drive_dossier_id is null or drive_dossier_id ~ '^[A-Za-z0-9_-]{10,}$'),
  add column if not exists drive_partage text not null default '',
  add column if not exists drive_erreur text not null default '';
