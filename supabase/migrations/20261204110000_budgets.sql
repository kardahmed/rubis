-- Outil central de l'agence, lot 2 : les budgets Ads d'un client.
-- Un bon de commande (client en mode « Bon de commande ») ou un budget payé d'avance (client en mode « Payé d'avance »,
-- rattaché à sa facture d'avance payée). Les deux portent les mêmes leviers, figés à la création :
-- la commission (ajoutée au budget), la part dépensée en pub, le taux du dollar et les frais de transaction.
-- Montants en dinars entiers.

-- Les bons de commande ont leur série de numéros (BC 2026-001…).
alter table public.profil
  add column prefixe_bc text not null default ('BC ' || to_char(now(), 'YYYY') || '-'),
  add column prochain_bc integer not null default 1 check (prochain_bc >= 1);

create or replace function public.prendre_numero(p_serie text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_prefixe text;
  v_numero integer;
begin
  insert into public.profil (user_id) values ((select auth.uid())) on conflict (user_id) do nothing;
  if p_serie = 'devis' then
    update public.profil set prochain_devis = prochain_devis + 1
      where user_id = (select auth.uid())
      returning prefixe_devis, prochain_devis - 1 into v_prefixe, v_numero;
  elsif p_serie = 'facture' then
    update public.profil set prochain_facture = prochain_facture + 1
      where user_id = (select auth.uid())
      returning prefixe_facture, prochain_facture - 1 into v_prefixe, v_numero;
  elsif p_serie = 'avoir' then
    update public.profil set prochain_avoir = prochain_avoir + 1
      where user_id = (select auth.uid())
      returning prefixe_avoir, prochain_avoir - 1 into v_prefixe, v_numero;
  elsif p_serie = 'bc' then
    update public.profil set prochain_bc = prochain_bc + 1
      where user_id = (select auth.uid())
      returning prefixe_bc, prochain_bc - 1 into v_prefixe, v_numero;
  else
    raise exception 'Série inconnue : %', p_serie;
  end if;
  if v_numero is null then
    raise exception 'Personne n’est connecté';
  end if;
  return v_prefixe || lpad(v_numero::text, 3, '0');
end;
$$;

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete restrict,
  genre text not null check (genre in ('bc', 'avance')),
  -- Bon de commande : son numéro. Budget payé d'avance : pas de numéro, il porte celui de sa facture.
  numero text,
  -- Budget payé d'avance : la facture d'avance payée. Une facture n'ouvre qu'un seul budget.
  facture_id uuid unique references public.factures (id) on delete restrict,
  date date not null default current_date,
  -- Budget vendu au client. La commission s'ajoute par-dessus.
  budget integer not null check (budget > 0),
  commission_pct numeric(5, 2) check (commission_pct >= 0 and commission_pct <= 100),
  -- Part du budget dépensée en pub ; le reste est la part gardée.
  part_pct numeric(5, 2) check (part_pct > 0 and part_pct <= 100),
  -- Taux du dollar et frais de transaction, figés pour ce budget.
  taux numeric(12, 2) check (taux > 0),
  transaction_pct numeric(5, 2) check (transaction_pct >= 0 and transaction_pct <= 100),
  -- En attente : créé par le client, il attend l'accord. Ouvert : les campagnes peuvent s'y lier.
  etat text not null default 'ouvert' check (etat in ('attente', 'ouvert', 'refuse', 'termine')),
  created_at timestamptz not null default now(),
  unique (user_id, numero),
  constraint budgets_genre check (
    (genre = 'bc' and numero is not null and facture_id is null) or (genre = 'avance' and numero is null and facture_id is not null)
  ),
  -- Un budget ouvert porte tous ses leviers.
  constraint budgets_leviers check (
    etat in ('attente', 'refuse')
    or (commission_pct is not null and part_pct is not null and taux is not null and transaction_pct is not null)
  )
);
create index budgets_client on public.budgets (client_id, created_at desc);

alter table public.budgets enable row level security;
create policy "lecture" on public.budgets for select to authenticated using (user_id = (select auth.uid()));
create policy "creation" on public.budgets for insert to authenticated with check (user_id = (select auth.uid()));
revoke all on table public.budgets from anon, authenticated;
grant select, insert on table public.budgets to authenticated;

-- Chaque budget créé est contrôlé ici, même inséré directement.
-- Bon de commande : le client est en mode « Bon de commande », et il prend le prochain numéro de la série.
-- Budget payé d'avance : le client est en mode « Payé d'avance », la facture est la sienne, validée et payée,
-- et son total est celui du budget avec sa commission.
create function public.controler_budget()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_mode text;
  v_facture record;
begin
  select c.budget_ads into v_mode from public.clients c where c.id = new.client_id and c.user_id = (select auth.uid());
  if v_mode is null then
    raise exception 'Ce client est introuvable';
  end if;
  new.user_id := (select auth.uid());
  new.created_at := now();
  new.etat := 'ouvert';
  if new.commission_pct is null or new.part_pct is null or new.taux is null or new.transaction_pct is null then
    raise exception 'Les leviers du budget sont incomplets';
  end if;
  if new.genre = 'bc' then
    if v_mode <> 'bc' then
      raise exception 'Ce client n’est pas en mode « Bon de commande »';
    end if;
    new.facture_id := null;
    new.numero := public.prendre_numero('bc');
  else
    if v_mode <> 'avance' then
      raise exception 'Ce client n’est pas en mode « Payé d’avance »';
    end if;
    new.numero := null;
    select f.client_id, f.statut, f.total, f.reste, f.avoir into v_facture from public.factures_vue f where f.id = new.facture_id;
    if not found or v_facture.client_id <> new.client_id then
      raise exception 'Cette facture n’est pas celle de ce client';
    end if;
    if v_facture.statut <> 'validee' or v_facture.reste > 0 or v_facture.avoir > 0 then
      raise exception 'La facture d’avance doit être validée et payée, sans avoir';
    end if;
    if v_facture.total <> new.budget + round(new.budget * new.commission_pct / 100) then
      raise exception 'Le budget et sa commission ne font pas le total de la facture';
    end if;
  end if;
  return new;
end;
$$;

create trigger budgets_controle
  before insert on public.budgets
  for each row execute function public.controler_budget();

-- Crée un budget : un bon de commande si aucune facture n'est donnée, sinon un budget payé d'avance sur cette facture.
create function public.creer_budget(
  p_client uuid, p_facture uuid, p_budget integer, p_commission numeric, p_part numeric, p_taux numeric, p_transaction numeric
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  insert into public.budgets (client_id, genre, facture_id, budget, commission_pct, part_pct, taux, transaction_pct)
  values (p_client, case when p_facture is null then 'bc' else 'avance' end, p_facture, p_budget, p_commission, p_part, p_taux, p_transaction)
  returning id;
$$;

revoke execute on function public.creer_budget(uuid, uuid, integer, numeric, numeric, numeric, numeric), public.controler_budget() from public, anon;
grant execute on function public.creer_budget(uuid, uuid, integer, numeric, numeric, numeric, numeric) to authenticated;

-- Mes combinaisons enregistrées : une commission et une part dépensée en pub, à reprendre d'un budget à l'autre.
create table public.combinaisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  commission_pct numeric(5, 2) not null check (commission_pct >= 0 and commission_pct <= 100),
  part_pct numeric(5, 2) not null check (part_pct > 0 and part_pct <= 100),
  created_at timestamptz not null default now(),
  unique (user_id, commission_pct, part_pct)
);

alter table public.combinaisons enable row level security;
create policy "proprietaire" on public.combinaisons for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on table public.combinaisons from anon, authenticated;
grant select, insert, delete on table public.combinaisons to authenticated;
