-- Dépenses réelles, lues sur un relevé bancaire : la date, le libellé du relevé, le montant (centimes compris) et la catégorie.
-- « Mes frais » garde aussi ses abonnements prévus (table frais) ; ici, ce qui a vraiment été payé.
create table public.depenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  libelle text not null default '',
  reference text not null default '',
  marchand text not null default '',
  montant numeric(14, 2) not null check (montant > 0),
  categorie text not null check (categorie in ('outils', 'publicite', 'banque', 'retrait', 'personnel', 'a_classer')),
  created_at timestamptz not null default now(),
  -- Une même ligne de relevé importée deux fois n'est enregistrée qu'une fois.
  unique (user_id, date, reference, libelle, montant)
);
create index depenses_user_date on public.depenses (user_id, date desc);

alter table public.depenses enable row level security;
create policy "proprietaire" on public.depenses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on table public.depenses from anon;
grant select, insert, update, delete on table public.depenses to authenticated;
