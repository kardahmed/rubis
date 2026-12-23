-- TikTok (étapes 1 à 3 validées le 21/12/2026) : la connexion de Rubis à mes comptes pub TikTok, ce qu'il y lit, et la
-- liaison des campagnes TikTok entrées à la main à leur campagne chez TikTok.
-- Comme pour Meta : le serveur écrit ces tables avec sa clé secrète, après avoir vérifié qui est connecté. Depuis
-- l'application, je peux seulement lire, cocher les comptes que Rubis doit lire et relier un compte à un compte pub de Rubis.

-- La connexion : qui l'a faite, ce que TikTok a accordé, quand la liste des comptes a été relue.
create table if not exists public.tiktok_connexions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nom text not null default '',
  portees text[] not null default '{}',
  connecte_le timestamptz not null default now(),
  liste_lue_le timestamptz
);
alter table public.tiktok_connexions enable row level security;
drop policy if exists "proprietaire" on public.tiktok_connexions;
create policy "proprietaire" on public.tiktok_connexions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.tiktok_connexions;
create policy "sauf_clients" on public.tiktok_connexions as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.tiktok_connexions from anon, authenticated;
grant select on table public.tiktok_connexions to authenticated;
grant select, insert, update, delete on table public.tiktok_connexions to service_role;

-- Le jeton de TikTok, écrit chiffré. Aucune règle : aucun compte connecté ne lit cette table, seul le serveur l'ouvre.
create table if not exists public.tiktok_jetons (
  user_id uuid primary key references auth.users (id) on delete cascade,
  jeton text not null check (jeton <> ''),
  cree_le timestamptz not null default now()
);
alter table public.tiktok_jetons enable row level security;
revoke all on table public.tiktok_jetons from anon, authenticated;
grant select, insert, update, delete on table public.tiktok_jetons to service_role;

-- Les comptes pub que TikTok donne à cette connexion. « lu » : Rubis lit ce compte. « donne » : TikTok le donne encore.
-- « *_le » : la dernière fois que chaque chose a été lue ; « historique_jusqua » : le jour le plus ancien déjà lu.
create table if not exists public.tiktok_comptes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  nom text not null default '',
  devise text not null default '',
  fuseau text not null default '',
  etat text not null default '',
  bc_id text not null default '',
  bc_nom text not null default '',
  cree_le timestamptz,
  lu boolean not null default false,
  compte_pub_id uuid references public.comptes_pub (id) on delete set null,
  donne boolean not null default true,
  vu_le timestamptz not null default now(),
  lu_le timestamptz,
  structure_le timestamptz,
  totaux_le timestamptz,
  repartitions_le timestamptz,
  historique_jusqua date,
  historique_fini boolean not null default false,
  primary key (user_id, id)
);
create unique index if not exists tiktok_comptes_relie on public.tiktok_comptes (user_id, compte_pub_id) where compte_pub_id is not null;
alter table public.tiktok_comptes enable row level security;
drop policy if exists "proprietaire" on public.tiktok_comptes;
create policy "proprietaire" on public.tiktok_comptes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.tiktok_comptes;
create policy "sauf_clients" on public.tiktok_comptes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.tiktok_comptes from anon, authenticated;
grant select on table public.tiktok_comptes to authenticated;
grant update (lu, compte_pub_id) on table public.tiktok_comptes to authenticated;
grant select, insert, update, delete on table public.tiktok_comptes to service_role;

-- Le compte pub relié appartient à la même personne.
create or replace function public.tiktok_comptes_verifier()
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
drop trigger if exists tiktok_comptes_verifier on public.tiktok_comptes;
create trigger tiktok_comptes_verifier before insert or update on public.tiktok_comptes
  for each row execute function public.tiktok_comptes_verifier();

-- Les campagnes, ad groups et pubs lus chez TikTok. « etat » : l'interrupteur (ENABLE, DISABLE) ;
-- « statut » : ce que TikTok dit de la diffusion (secondary_status).
create table if not exists public.tiktok_campagnes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  nom text not null default '',
  objectif text not null default '',
  etat text not null default '',
  statut text not null default '',
  budget numeric(14, 2),
  mode_budget text not null default '',
  cree_le timestamptz,
  modifie_le timestamptz,
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists tiktok_campagnes_compte on public.tiktok_campagnes (user_id, compte_id);

create table if not exists public.tiktok_adgroups (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  campagne_id text not null default '',
  nom text not null default '',
  etat text not null default '',
  statut text not null default '',
  debut timestamptz,
  fin timestamptz,
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists tiktok_adgroups_campagne on public.tiktok_adgroups (user_id, campagne_id);

create table if not exists public.tiktok_ads (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  campagne_id text not null default '',
  adgroup_id text not null default '',
  nom text not null default '',
  etat text not null default '',
  statut text not null default '',
  video_id text not null default '',
  texte text not null default '',
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists tiktok_ads_campagne on public.tiktok_ads (user_id, campagne_id);

-- Les chiffres d'une pub pour un jour (le jour du compte). La dépense est dans la devise du compte.
create table if not exists public.tiktok_jours (
  user_id uuid not null references auth.users (id) on delete cascade,
  ad_id text not null,
  jour date not null,
  compte_id text not null,
  campagne_id text not null default '',
  adgroup_id text not null default '',
  depense numeric(14, 4) not null default 0,
  impressions bigint not null default 0,
  clics bigint not null default 0,
  lectures bigint not null default 0,
  vues_2s bigint not null default 0,
  vues_6s bigint not null default 0,
  p25 bigint not null default 0,
  p50 bigint not null default 0,
  p75 bigint not null default 0,
  p100 bigint not null default 0,
  jaime bigint not null default 0,
  commentaires bigint not null default 0,
  partages bigint not null default 0,
  abonnes bigint not null default 0,
  visites_profil bigint not null default 0,
  conversions bigint not null default 0,
  lu_le timestamptz not null default now(),
  primary key (user_id, ad_id, jour)
);
create index if not exists tiktok_jours_campagne on public.tiktok_jours (user_id, campagne_id, jour);

-- Les totaux depuis le début, par campagne, ad group et pub : la couverture et la répétition ne s'additionnent pas jour
-- par jour, TikTok les compte sans doublon.
create table if not exists public.tiktok_totaux (
  user_id uuid not null references auth.users (id) on delete cascade,
  niveau text not null check (niveau in ('campagne', 'adgroup', 'ad')),
  id text not null,
  compte_id text not null,
  depense numeric(14, 4) not null default 0,
  impressions bigint not null default 0,
  couverture bigint not null default 0,
  repetition numeric(10, 4),
  clics bigint not null default 0,
  lectures bigint not null default 0,
  vues_2s bigint not null default 0,
  vues_6s bigint not null default 0,
  p25 bigint not null default 0,
  p50 bigint not null default 0,
  p75 bigint not null default 0,
  p100 bigint not null default 0,
  jaime bigint not null default 0,
  commentaires bigint not null default 0,
  partages bigint not null default 0,
  abonnes bigint not null default 0,
  visites_profil bigint not null default 0,
  conversions bigint not null default 0,
  lu_le timestamptz not null default now(),
  primary key (user_id, niveau, id)
);

-- L'âge et le genre, la région et l'emplacement de chaque campagne, sur sa dernière année.
create table if not exists public.tiktok_repartitions (
  user_id uuid not null references auth.users (id) on delete cascade,
  campagne_id text not null,
  genre text not null check (genre in ('age_genre', 'region', 'emplacement')),
  cle text not null,
  compte_id text not null,
  depense numeric(14, 4) not null default 0,
  impressions bigint not null default 0,
  clics bigint not null default 0,
  conversions bigint not null default 0,
  lu_le timestamptz not null default now(),
  primary key (user_id, campagne_id, genre, cle)
);

-- Le journal des lectures : chaque étape, son état et la réponse de TikTok quand elle n'a pas abouti.
create table if not exists public.tiktok_lectures (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  quoi text not null,
  compte_id text not null default '',
  debut timestamptz not null default now(),
  fin timestamptz,
  lignes integer not null default 0,
  etat text not null default 'ok' check (etat in ('ok', 'erreur', 'limite')),
  message text not null default ''
);
create index if not exists tiktok_lectures_recentes on public.tiktok_lectures (user_id, debut desc);

-- Lecture seule pour moi ; le serveur écrit.
do $$
declare
  t text;
begin
  foreach t in array array['tiktok_campagnes', 'tiktok_adgroups', 'tiktok_ads', 'tiktok_jours', 'tiktok_totaux', 'tiktok_repartitions', 'tiktok_lectures'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "proprietaire" on public.%I', t);
    execute format('create policy "proprietaire" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists "sauf_clients" on public.%I', t);
    execute format('create policy "sauf_clients" on public.%I as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()))', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end;
$$;
grant usage, select on sequence public.tiktok_lectures_id_seq to service_role;

-- Étape 2 : une campagne de Rubis reliée à sa campagne chez TikTok. Elle prend alors ses chiffres chez TikTok.
alter table public.campagnes
  add column if not exists tiktok_campagne_id text check (tiktok_campagne_id ~ '^[0-9]{1,32}$');
create unique index if not exists campagnes_tiktok on public.campagnes (user_id, tiktok_campagne_id) where tiktok_campagne_id is not null;
