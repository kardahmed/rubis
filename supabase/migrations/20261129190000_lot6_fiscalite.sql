-- Lot 6 : fiscalité de l'auto-entrepreneur.
-- Repères par défaut, à confirmer auprès de la recette des impôts ou d'un comptable :
-- IFU à 0,5 % du chiffre d'affaires encaissé, 10 000 DA au minimum par an ; CASNOS forfaitaire ; plafond du statut.

alter table public.profil
  add column ifu_taux numeric(5, 2) not null default 0.5 check (ifu_taux >= 0),
  add column ifu_minimum integer not null default 10000 check (ifu_minimum >= 0),
  add column casnos integer not null default 24000 check (casnos >= 0),
  add column plafond integer not null default 5000000 check (plafond > 0);

-- Une ligne par démarche faite dans l'exercice : G12 (prévisionnelle), G12 bis (définitive), CASNOS.
create table public.declarations (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercice integer not null check (exercice between 2020 and 2100),
  type text not null check (type in ('g12', 'g12bis', 'casnos')),
  fait_le date not null default current_date,
  primary key (user_id, exercice, type)
);

alter table public.declarations enable row level security;

create policy "proprietaire" on public.declarations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
