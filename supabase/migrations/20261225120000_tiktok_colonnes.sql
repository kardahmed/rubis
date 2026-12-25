-- Media buying, onglet TikTok, « Colonnes » (lot E, maquette validée le 25/12/2026) : comme pour Meta, le préréglage choisi
-- reste en place à la prochaine visite, avec mes préréglages et mes indicateurs à moi. Ils sont à part de ceux de Meta :
-- TikTok n'a pas les mêmes colonnes (vues de 2 et 6 secondes, J'aime, abonnés gagnés, visites du profil, conversions).

-- Mes préréglages de TikTok : un nom, et les colonnes dans l'ordre du tableau.
create table if not exists public.tiktok_buying_prereglages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 60),
  colonnes jsonb not null default '[]' check (jsonb_typeof(colonnes) = 'array'),
  cree_le timestamptz not null default now(),
  unique (user_id, nom)
);

-- Mes indicateurs de TikTok : « Couverture ÷ Abonnés gagnés ». La formule est une suite d'indicateurs et de signes.
create table if not exists public.tiktok_buying_indicateurs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 60),
  formule jsonb not null check (jsonb_typeof(formule) = 'array'),
  format text not null default 'nombre' check (format in ('nombre', 'pourcentage', 'dollars')),
  description text not null default '' check (char_length(description) <= 200),
  cree_le timestamptz not null default now(),
  unique (user_id, nom)
);

-- Ce qui est affiché en ce moment sur l'onglet TikTok : un préréglage de Rubis (« performance »…), un des miens (« p:<id> »),
-- ou des colonnes choisies à la main (« libre »).
create table if not exists public.tiktok_buying_reglages (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  prereglage text not null default 'performance' check (char_length(prereglage) <= 60),
  colonnes jsonb not null default '[]' check (jsonb_typeof(colonnes) = 'array'),
  modifie_le timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['tiktok_buying_prereglages', 'tiktok_buying_indicateurs', 'tiktok_buying_reglages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "proprietaire" on public.%I', t);
    execute format('create policy "proprietaire" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists "sauf_clients" on public.%I', t);
    execute format('create policy "sauf_clients" on public.%I as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()))', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end;
$$;
