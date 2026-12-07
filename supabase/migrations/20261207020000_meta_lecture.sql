-- Meta, lot 2 (06/12/2026) : ce que Rubis lit dans les comptes pub cochés.
-- Les campagnes, les ad sets et les pubs ; leurs chiffres jour par jour, pub par pub ; leurs totaux depuis le début ;
-- et le journal des lectures, pour voir ce qui a été lu et ce qui a échoué.
-- Seul le serveur écrit ces tables (avec sa clé secrète). Depuis l'application, je les lis, et aucun compte client n'y entre.

-- Où en est la lecture de chaque compte. « historique_jusqua » : le jour le plus ancien déjà lu.
alter table public.meta_comptes
  add column if not exists cree_le timestamptz,
  add column if not exists structure_lue_le timestamptz,
  add column if not exists recent_lu_le timestamptz,
  add column if not exists semaine_lue_le timestamptz,
  add column if not exists totaux_lus_le timestamptz,
  add column if not exists historique_jusqua date,
  add column if not exists historique_fini boolean not null default false;
-- Une seule lecture à la fois : l'heure de départ de celle qui tourne.
alter table public.meta_connexions add column if not exists lecture_debut timestamptz;

-- Les budgets sont gardés comme Meta les donne : dans la plus petite unité de la devise du compte.
create table if not exists public.meta_campagnes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  nom text not null default '',
  objectif text not null default '',
  -- « statut » : ce que j'ai réglé. « etat » : ce que Meta fait vraiment (en diffusion, en pause, en examen…).
  statut text not null default '',
  etat text not null default '',
  achat text not null default '',
  budget_jour bigint,
  budget_total bigint,
  debut timestamptz,
  fin timestamptz,
  cree_le timestamptz,
  modifie_le timestamptz,
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists meta_campagnes_compte on public.meta_campagnes (user_id, compte_id);

create table if not exists public.meta_adsets (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  campagne_id text not null default '',
  nom text not null default '',
  statut text not null default '',
  etat text not null default '',
  -- Ce que l'ad set cherche (appels, conversations, clics…), où il envoie, et sur quoi Meta facture.
  but text not null default '',
  destination text not null default '',
  facturation text not null default '',
  budget_jour bigint,
  budget_total bigint,
  debut timestamptz,
  fin timestamptz,
  ciblage jsonb not null default '{}',
  objet jsonb not null default '{}',
  horaires jsonb not null default '[]',
  cree_le timestamptz,
  modifie_le timestamptz,
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists meta_adsets_campagne on public.meta_adsets (user_id, campagne_id);

create table if not exists public.meta_ads (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  campagne_id text not null default '',
  adset_id text not null default '',
  nom text not null default '',
  statut text not null default '',
  etat text not null default '',
  creatif_id text not null default '',
  cree_le timestamptz,
  modifie_le timestamptz,
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists meta_ads_adset on public.meta_ads (user_id, adset_id);

-- Les chiffres d'une pub pour un jour (le jour du compte). La dépense est dans la devise du compte.
-- « actions » garde tout ce que Meta compte (appels, conversations, clics sur le lien…), par nom d'action.
create table if not exists public.meta_jours (
  user_id uuid not null references auth.users (id) on delete cascade,
  ad_id text not null,
  jour date not null,
  compte_id text not null,
  campagne_id text not null default '',
  adset_id text not null default '',
  depense numeric(18, 4) not null default 0,
  impressions bigint not null default 0,
  couverture bigint not null default 0,
  clics bigint not null default 0,
  clics_lien bigint not null default 0,
  -- Le résultat tel que Meta le compte pour cette pub, et son nom. Vide : Meta ne l'a pas donné.
  resultats numeric(18, 4),
  resultat_type text not null default '',
  lectures bigint not null default 0,
  vues_3s bigint not null default 0,
  thruplays bigint not null default 0,
  p25 bigint not null default 0,
  p50 bigint not null default 0,
  p75 bigint not null default 0,
  p95 bigint not null default 0,
  p100 bigint not null default 0,
  temps_moyen numeric(10, 2),
  actions jsonb not null default '{}',
  lu_le timestamptz not null default now(),
  primary key (user_id, ad_id, jour)
);
create index if not exists meta_jours_campagne on public.meta_jours (user_id, campagne_id, jour);
create index if not exists meta_jours_compte on public.meta_jours (user_id, compte_id, jour);

-- Les totaux d'une campagne, d'un ad set ou d'une pub depuis son début. La couverture ne s'additionne pas d'un jour
-- à l'autre : c'est ici qu'elle se lit.
create table if not exists public.meta_totaux (
  user_id uuid not null references auth.users (id) on delete cascade,
  niveau text not null check (niveau in ('campagne', 'adset', 'ad')),
  id text not null,
  compte_id text not null,
  depense numeric(18, 4) not null default 0,
  impressions bigint not null default 0,
  couverture bigint not null default 0,
  clics bigint not null default 0,
  clics_lien bigint not null default 0,
  resultats numeric(18, 4),
  resultat_type text not null default '',
  lectures bigint not null default 0,
  vues_3s bigint not null default 0,
  thruplays bigint not null default 0,
  actions jsonb not null default '{}',
  debut date,
  fin date,
  lu_le timestamptz not null default now(),
  primary key (user_id, niveau, id)
);

-- Le journal des lectures : une ligne par étape (structure, chiffres récents, historique…), réussie ou non.
create table if not exists public.meta_lectures (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  compte_id text not null default '',
  quoi text not null,
  debut timestamptz not null default now(),
  duree_ms integer not null default 0,
  lignes integer not null default 0,
  etat text not null check (etat in ('ok', 'erreur', 'limite')),
  message text not null default ''
);
create index if not exists meta_lectures_recent on public.meta_lectures (user_id, debut desc);

-- Les mêmes droits partout : je lis, le serveur écrit, aucun compte client n'entre.
do $$
declare
  t text;
begin
  foreach t in array array['meta_campagnes', 'meta_adsets', 'meta_ads', 'meta_jours', 'meta_totaux', 'meta_lectures'] loop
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
