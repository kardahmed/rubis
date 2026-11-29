-- Lot 5 : mes frais (mes propres abonnements : outils, logiciels, nom de domaine…).

create table public.frais (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (nom <> ''),
  rythme text not null default 'mensuel' check (rythme in ('mensuel', 'annuel')),
  montant integer not null default 0 check (montant >= 0),
  prochain_paiement date,
  created_at timestamptz not null default now()
);
create index frais_user on public.frais (user_id, prochain_paiement);

alter table public.frais enable row level security;

create policy "proprietaire" on public.frais for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
