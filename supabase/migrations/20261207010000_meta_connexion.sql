-- Meta, lot 1 (décidé le 06/12/2026 : « go sans arrêter ») : la connexion de Rubis à mes comptes pub Meta.
-- Une seule connexion, avec mon profil Facebook : elle donne tous les comptes pub et toutes les pages auxquels j'ai accès.
-- Le serveur écrit ces tables avec sa clé secrète, après avoir vérifié qui est connecté. Depuis l'application, je peux
-- seulement lire, cocher ce que Rubis doit lire, et relier un compte de Meta à un de mes comptes pub de Rubis.

-- La connexion : qui est connecté, ce que Meta a accordé, jusqu'à quand.
create table if not exists public.meta_connexions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  meta_id text not null check (meta_id <> ''),
  nom text not null default '',
  accordees text[] not null default '{}',
  refusees text[] not null default '{}',
  connecte_le timestamptz not null default now(),
  -- Vide : Meta n'a pas donné de date de fin.
  expire_le timestamptz,
  -- Dernière fois que la liste des comptes et des pages a été relue chez Meta.
  liste_lue_le timestamptz
);
alter table public.meta_connexions enable row level security;
drop policy if exists "proprietaire" on public.meta_connexions;
create policy "proprietaire" on public.meta_connexions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.meta_connexions;
create policy "sauf_clients" on public.meta_connexions as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.meta_connexions from anon, authenticated;
grant select on table public.meta_connexions to authenticated;
grant select, insert, update, delete on table public.meta_connexions to service_role;

-- Le jeton de Meta, écrit chiffré. Aucune règle : aucun compte connecté ne lit cette table, seul le serveur l'ouvre.
create table if not exists public.meta_jetons (
  user_id uuid primary key references auth.users (id) on delete cascade,
  jeton text not null check (jeton <> ''),
  cree_le timestamptz not null default now()
);
alter table public.meta_jetons enable row level security;
revoke all on table public.meta_jetons from anon, authenticated;
grant select, insert, update, delete on table public.meta_jetons to service_role;

-- Les comptes pub que Meta donne à cette connexion. « lu » : Rubis lit ce compte. « donne » : Meta le donne encore.
create table if not exists public.meta_comptes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  nom text not null default '',
  devise text not null default '',
  fuseau text not null default '',
  -- L'état du compte chez Meta (1 actif, 2 désactivé, 3 non réglé, 9 délai de grâce, 101 fermé…).
  etat integer not null default 0,
  bm_id text not null default '',
  bm_nom text not null default '',
  lu boolean not null default false,
  -- Mon compte pub de Rubis relié : sa devise et son taux servent aux calculs.
  compte_pub_id uuid references public.comptes_pub (id) on delete set null,
  donne boolean not null default true,
  vu_le timestamptz not null default now(),
  -- Dernière lecture de ses chiffres.
  lu_le timestamptz,
  primary key (user_id, id)
);
-- Un compte pub de Rubis ne se relie qu'à un seul compte de Meta.
create unique index if not exists meta_comptes_relie on public.meta_comptes (user_id, compte_pub_id) where compte_pub_id is not null;
alter table public.meta_comptes enable row level security;
drop policy if exists "proprietaire" on public.meta_comptes;
create policy "proprietaire" on public.meta_comptes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.meta_comptes;
create policy "sauf_clients" on public.meta_comptes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.meta_comptes from anon, authenticated;
grant select on table public.meta_comptes to authenticated;
grant update (lu, compte_pub_id) on table public.meta_comptes to authenticated;
grant select, insert, update, delete on table public.meta_comptes to service_role;

-- Le compte pub relié appartient à la même personne.
create or replace function public.meta_comptes_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.compte_pub_id is not null and not exists (
    select 1 from public.comptes_pub c where c.id = new.compte_pub_id and c.user_id = new.user_id
  ) then
    raise exception 'Compte pub introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists meta_comptes_verifier on public.meta_comptes;
create trigger meta_comptes_verifier before insert or update on public.meta_comptes
  for each row execute function public.meta_comptes_verifier();

-- Les pages que Meta donne à cette connexion. « lue » : Rubis lit le contenu de ses pubs.
create table if not exists public.meta_pages (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  nom text not null default '',
  categorie text not null default '',
  lue boolean not null default false,
  donnee boolean not null default true,
  vue_le timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.meta_pages enable row level security;
drop policy if exists "proprietaire" on public.meta_pages;
create policy "proprietaire" on public.meta_pages for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.meta_pages;
create policy "sauf_clients" on public.meta_pages as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.meta_pages from anon, authenticated;
grant select on table public.meta_pages to authenticated;
grant update (lue) on table public.meta_pages to authenticated;
grant select, insert, update, delete on table public.meta_pages to service_role;
