-- Nigrou, l'agent d'Ahmad (07/12/2026) : ses réglages et ses droits sur Meta, la conversation, le journal de ce qu'il fait,
-- et les règles qu'Ahmad lui écrit. Tout est à moi seul (aucun client ne voit Nigrou).
create table if not exists public.nigrou_reglages (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nom text not null default 'Nigrou',
  heure_point integer not null default 7 check (heure_point between 0 and 23),
  par_email boolean not null default false,
  point_envoye_le date,
  droits jsonb not null default '{}',
  modifie_le timestamptz not null default now()
);
create table if not exists public.nigrou_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  qui text not null check (qui in ('moi', 'nigrou')),
  texte text not null default '',
  carte jsonb,
  page text not null default '',
  cree_le timestamptz not null default now()
);
create index if not exists nigrou_messages_user on public.nigrou_messages (user_id, cree_le desc);
create table if not exists public.nigrou_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  origine text not null default 'ordre' check (origine in ('ordre', 'regle')),
  demande text not null default '',
  cible text not null default '',
  avant text not null default '',
  apres text not null default '',
  resultat text not null check (resultat in ('fait', 'refuse_droits', 'refuse_regle', 'erreur', 'prepare', 'prevenu')),
  detail text not null default '',
  cree_le timestamptz not null default now()
);
create index if not exists nigrou_journal_user on public.nigrou_journal (user_id, cree_le desc);
create table if not exists public.nigrou_regles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null,
  genre text not null check (genre in ('depense_jour', 'sans_resultat', 'cout_resultat')),
  seuil numeric(14, 4) not null check (seuil > 0),
  jours integer not null default 1 check (jours between 1 and 30),
  alors text not null default 'pause' check (alors in ('pause', 'prevenir')),
  active boolean not null default true,
  declenchee_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists nigrou_regles_user on public.nigrou_regles (user_id);
alter table public.nigrou_reglages enable row level security;
alter table public.nigrou_messages enable row level security;
alter table public.nigrou_journal enable row level security;
alter table public.nigrou_regles enable row level security;
drop policy if exists "les miens" on public.nigrou_reglages;
create policy "les miens" on public.nigrou_reglages for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "les miens" on public.nigrou_messages;
create policy "les miens" on public.nigrou_messages for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "les miens" on public.nigrou_journal;
create policy "les miens" on public.nigrou_journal for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "les miennes" on public.nigrou_regles;
create policy "les miennes" on public.nigrou_regles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.nigrou_reglages, public.nigrou_messages, public.nigrou_journal, public.nigrou_regles to authenticated;
grant select, insert, update, delete on public.nigrou_reglages, public.nigrou_messages, public.nigrou_journal, public.nigrou_regles to service_role;
