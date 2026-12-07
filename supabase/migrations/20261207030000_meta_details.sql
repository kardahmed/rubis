-- Meta, lot 2 bis (06/12/2026) : le détail des chiffres, et le journal des modifications.
-- Heure par heure pour chaque campagne ; par âge et genre, par emplacement et par région pour chaque ad set ;
-- et ce qui a été modifié dans le compte, par qui et quand (le journal de Meta).
-- Seul le serveur écrit ces tables. Depuis l'application, je les lis, et aucun compte client n'y entre.

-- Où en est la lecture de chaque détail. « …_jusqua » : le jour le plus ancien déjà lu.
alter table public.meta_comptes
  add column if not exists heures_lues_le timestamptz,
  add column if not exists heures_jusqua date,
  add column if not exists heures_fini boolean not null default false,
  add column if not exists repartitions_lues_le timestamptz,
  add column if not exists repartitions_jusqua date,
  add column if not exists repartitions_fini boolean not null default false,
  add column if not exists journal_lu_le timestamptz,
  add column if not exists journal_jusqua date,
  add column if not exists journal_fini boolean not null default false;

-- Les chiffres d'une campagne pour une heure, à l'heure du compte (l'écran les montre à l'heure d'Algérie).
-- Meta ne compte pas de couverture heure par heure.
create table if not exists public.meta_heures (
  user_id uuid not null references auth.users (id) on delete cascade,
  campagne_id text not null,
  jour date not null,
  heure smallint not null check (heure between 0 and 23),
  compte_id text not null,
  depense numeric(18, 4) not null default 0,
  impressions bigint not null default 0,
  clics bigint not null default 0,
  clics_lien bigint not null default 0,
  resultats numeric(18, 4),
  resultat_type text not null default '',
  actions jsonb not null default '{}',
  lu_le timestamptz not null default now(),
  primary key (user_id, campagne_id, jour, heure)
);
create index if not exists meta_heures_compte on public.meta_heures (user_id, compte_id, jour);

-- Les chiffres d'un ad set pour un jour, répartis. « genre » : age_genre, emplacement ou region.
-- « cle » : « 25-34|female », « facebook|feed », « Chlef Province »…
create table if not exists public.meta_repartitions (
  user_id uuid not null references auth.users (id) on delete cascade,
  adset_id text not null,
  jour date not null,
  genre text not null check (genre in ('age_genre', 'emplacement', 'region')),
  cle text not null,
  compte_id text not null,
  campagne_id text not null default '',
  depense numeric(18, 4) not null default 0,
  impressions bigint not null default 0,
  clics bigint not null default 0,
  clics_lien bigint not null default 0,
  resultats numeric(18, 4),
  resultat_type text not null default '',
  actions jsonb not null default '{}',
  lu_le timestamptz not null default now(),
  primary key (user_id, adset_id, jour, genre, cle)
);
create index if not exists meta_repartitions_campagne on public.meta_repartitions (user_id, campagne_id, jour);

-- Le journal des modifications de Meta : une ligne par changement.
create table if not exists public.meta_journal (
  user_id uuid not null references auth.users (id) on delete cascade,
  compte_id text not null,
  quand timestamptz not null,
  type text not null,
  objet_id text not null default '',
  libelle text not null default '',
  qui text not null default '',
  objet_nom text not null default '',
  objet_type text not null default '',
  details jsonb not null default '{}',
  lu_le timestamptz not null default now(),
  primary key (user_id, compte_id, quand, type, objet_id)
);
create index if not exists meta_journal_objet on public.meta_journal (user_id, objet_id, quand);

do $$
declare
  t text;
begin
  foreach t in array array['meta_heures', 'meta_repartitions', 'meta_journal'] loop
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
