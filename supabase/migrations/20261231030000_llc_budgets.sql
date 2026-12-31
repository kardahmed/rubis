-- LLC, bons de commande et budgets Ads (demande d'Ahmad du 31/12/2026, « tout en LLC aussi ») : comme ceux de l'auto-entreprise,
-- dans la devise du client. Un bon de commande (série PO 2026-001…) ou un budget payé d'avance (rattaché à sa facture de la LLC
-- validée). Les leviers se figent à la création : la commission (ajoutée au budget), la part dépensée en pub, le prix du dollar
-- (1 pour un budget en dollars) et les frais de transaction. Les campagnes Meta du client se rattachent à un de ses budgets.
begin;

alter table public.llc add column if not exists prefixe_bc text not null default ('PO ' || to_char(now(), 'YYYY') || '-');
alter table public.llc add column if not exists prochain_bc integer not null default 1;
alter table public.llc drop constraint if exists llc_prefixe_bc_check;
alter table public.llc add constraint llc_prefixe_bc_check check (char_length(prefixe_bc) between 1 and 20);
alter table public.llc drop constraint if exists llc_prochain_bc_check;
alter table public.llc add constraint llc_prochain_bc_check check (prochain_bc between 1 and 999999);

create table if not exists public.llc_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.llc_clients (id) on delete restrict,
  genre text not null check (genre in ('bc', 'avance')),
  -- Bon de commande : son numéro. Budget payé d'avance : pas de numéro, il porte celui de sa facture.
  numero text check (char_length(numero) <= 40),
  facture_id uuid unique references public.llc_factures (id) on delete restrict,
  date date not null default current_date,
  devise text not null default 'USD' check (devise in ('USD', 'EUR')),
  -- Budget vendu au client, dans sa devise. La commission s'ajoute par-dessus.
  budget numeric(14, 2) not null check (budget > 0),
  commission_pct numeric(5, 2) not null default 0 check (commission_pct between 0 and 100),
  -- Part du budget dépensée en pub ; le reste est la part gardée.
  part_pct numeric(5, 2) not null check (part_pct > 0 and part_pct <= 100),
  -- Dollars pour une unité de la devise du budget (1 en dollars), et frais de transaction sur le paiement de la pub.
  taux numeric(12, 6) not null default 1 check (taux > 0),
  transaction_pct numeric(5, 2) not null default 0 check (transaction_pct between 0 and 100),
  etat text not null default 'ouvert' check (etat in ('ouvert', 'termine')),
  created_at timestamptz not null default now(),
  constraint llc_budgets_genre check (
    (genre = 'bc' and numero is not null and facture_id is null) or (genre = 'avance' and numero is null and facture_id is not null)
  ),
  constraint llc_budgets_taux_dollars check (devise <> 'USD' or taux = 1)
);
create unique index if not exists llc_budgets_numero on public.llc_budgets (user_id, numero) where numero is not null;
create index if not exists llc_budgets_client on public.llc_budgets (client_id, created_at desc);

alter table public.llc_budgets enable row level security;
drop policy if exists "proprietaire" on public.llc_budgets;
create policy "proprietaire" on public.llc_budgets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_budgets;
create policy "sauf_clients" on public.llc_budgets as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_budgets from anon, authenticated;
grant select, insert, update, delete on table public.llc_budgets to authenticated;

-- Un budget vise un client de la même personne ; payé d'avance, une facture validée de ce client. Ses leviers se figent :
-- seul son état change ensuite.
create or replace function public.llc_budgets_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.llc_clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'client introuvable';
  end if;
  if new.facture_id is not null and not exists (
    select 1 from public.llc_factures f where f.id = new.facture_id and f.user_id = new.user_id and f.client_id = new.client_id and f.statut = 'validee'
  ) then
    raise exception 'facture introuvable';
  end if;
  if tg_op = 'UPDATE' and (
    new.client_id, new.genre, new.numero, new.facture_id, new.date, new.devise, new.budget, new.commission_pct, new.part_pct, new.taux, new.transaction_pct, new.user_id
  ) is distinct from (
    old.client_id, old.genre, old.numero, old.facture_id, old.date, old.devise, old.budget, old.commission_pct, old.part_pct, old.taux, old.transaction_pct, old.user_id
  ) then
    raise exception 'budget : seul son état change';
  end if;
  return new;
end;
$$;
drop trigger if exists llc_budgets_controle on public.llc_budgets;
create trigger llc_budgets_controle before insert or update on public.llc_budgets
  for each row execute function public.llc_budgets_verifier();

-- Les campagnes d'un client de la LLC se rattachent à un de ses budgets. Une campagne qui change de client perd le sien.
alter table public.llc_meta_campagnes add column if not exists budget_id uuid references public.llc_budgets (id) on delete set null;
create or replace function public.llc_meta_campagnes_budget()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.client_id is distinct from old.client_id then
    new.budget_id := null;
  end if;
  if new.budget_id is not null and not exists (
    select 1 from public.llc_budgets b where b.id = new.budget_id and b.client_id = new.client_id and b.user_id = new.user_id
  ) then
    raise exception 'budget introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists llc_meta_campagnes_budget on public.llc_meta_campagnes;
create trigger llc_meta_campagnes_budget before insert or update on public.llc_meta_campagnes
  for each row execute function public.llc_meta_campagnes_budget();

-- Ouvrir un budget : un bon de commande prend le numéro suivant de la série de la LLC, sans trou.
create or replace function public.llc_ouvrir_budget(
  p_client uuid, p_genre text, p_facture uuid, p_date date, p_devise text, p_budget numeric,
  p_commission numeric, p_part numeric, p_taux numeric, p_transaction numeric
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_prefixe text;
  v_numero integer;
  v_texte text;
  v_id uuid;
begin
  if p_genre = 'bc' then
    update public.llc set prochain_bc = prochain_bc + 1
      where user_id = (select auth.uid())
      returning prefixe_bc, prochain_bc - 1 into v_prefixe, v_numero;
    if v_numero is null then
      raise exception 'informations de la LLC manquantes';
    end if;
    v_texte := v_prefixe || lpad(v_numero::text, 3, '0');
  end if;
  insert into public.llc_budgets (client_id, genre, numero, facture_id, date, devise, budget, commission_pct, part_pct, taux, transaction_pct)
    values (p_client, p_genre, v_texte, case when p_genre = 'avance' then p_facture end, p_date, p_devise, p_budget, p_commission, p_part,
      case when p_devise = 'USD' then 1 else p_taux end, p_transaction)
    returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.llc_ouvrir_budget(uuid, text, uuid, date, text, numeric, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.llc_ouvrir_budget(uuid, text, uuid, date, text, numeric, numeric, numeric, numeric, numeric) to authenticated;

commit;
