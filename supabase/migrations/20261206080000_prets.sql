-- Prêts (maquette validée le 06/12/2026) : l'argent qu'Ahmad a prêté, et ce qu'on lui rend.
-- Un prêt sort de son argent à lui : il ne compte ni dans le chiffre d'affaires, ni dans l'argent du travail
-- (rien n'est écrit dans la trésorerie). On peut rendre en plusieurs fois, jamais plus que ce qui reste.

create table if not exists public.prets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  qui text not null check (char_length(qui) between 1 and 120),
  devise text not null check (devise in ('DZD', 'USD', 'EUR')),
  montant numeric(14, 2) not null check (montant > 0),
  -- Facultative : le jour où l'argent a été prêté.
  date date,
  note text not null default '' check (char_length(note) <= 240),
  created_at timestamptz not null default now()
);
create index if not exists prets_user on public.prets (user_id);

create table if not exists public.remboursements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pret_id uuid not null references public.prets (id) on delete cascade,
  montant numeric(14, 2) not null check (montant > 0),
  date date not null,
  created_at timestamptz not null default now()
);
create index if not exists remboursements_pret on public.remboursements (pret_id);

alter table public.prets enable row level security;
drop policy if exists "proprietaire" on public.prets;
create policy "proprietaire" on public.prets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.prets;
create policy "sauf_clients" on public.prets as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.prets from anon, authenticated;
grant select, insert, update, delete on table public.prets to authenticated;

alter table public.remboursements enable row level security;
drop policy if exists "proprietaire" on public.remboursements;
create policy "proprietaire" on public.remboursements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.remboursements;
create policy "sauf_clients" on public.remboursements as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.remboursements from anon, authenticated;
grant select, insert, update, delete on table public.remboursements to authenticated;

-- Un remboursement vise un prêt de la même personne et ne dépasse pas ce qui reste à rendre.
create or replace function public.remboursements_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_montant numeric;
  v_rendu numeric;
begin
  select montant into v_montant from public.prets where id = new.pret_id and user_id = new.user_id for update;
  if v_montant is null then
    raise exception 'Prêt introuvable';
  end if;
  select coalesce(sum(montant), 0) into v_rendu from public.remboursements where pret_id = new.pret_id and id <> new.id;
  if v_rendu + new.montant > v_montant then
    raise exception 'Le remboursement dépasse ce qui reste à rendre';
  end if;
  return new;
end;
$$;
drop trigger if exists remboursements_verifier on public.remboursements;
create trigger remboursements_verifier before insert or update on public.remboursements
  for each row execute function public.remboursements_verifier();

-- Un prêt ne descend pas sous ce qui a déjà été rendu.
create or replace function public.prets_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.montant < (select coalesce(sum(montant), 0) from public.remboursements where pret_id = new.id) then
    raise exception 'Le prêt ne peut pas être plus petit que ce qui a déjà été rendu';
  end if;
  return new;
end;
$$;
drop trigger if exists prets_verifier on public.prets;
create trigger prets_verifier before update of montant on public.prets
  for each row execute function public.prets_verifier();

-- Chaque prêt avec ce qui a été rendu, ce qui reste, et le jour du dernier remboursement.
create or replace view public.prets_vue with (security_invoker = true) as
select
  p.id, p.user_id, p.qui, p.devise, p.montant, p.date, p.note, p.created_at,
  r.rendu,
  (p.montant - r.rendu) as reste,
  r.dernier
from public.prets p
cross join lateral (
  select coalesce(sum(x.montant), 0)::numeric(14, 2) as rendu, max(x.date) as dernier
  from public.remboursements x where x.pret_id = p.id
) r;
revoke all on public.prets_vue from anon, authenticated;
grant select on public.prets_vue to authenticated;
