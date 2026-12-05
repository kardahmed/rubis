-- Trésorerie (décisions du 05/12/2026) : ses comptes, l'argent qui passe de l'un à l'autre,
-- et les soldes de la banque qu'il recopie. Sur chaque compte : l'argent du travail (ce que Rubis suit)
-- et le solde de la banque ; la différence est son argent à lui. Le chiffre d'affaires à déclarer ne change pas.

-- Ses comptes. « Espèces en main » (genre especes, en DA) existe une seule fois par personne.
create table if not exists public.comptes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 80),
  banque text not null default '' check (char_length(banque) <= 80),
  devise text not null default 'DZD' check (devise in ('DZD', 'USD', 'EUR')),
  genre text not null default 'banque' check (genre in ('banque', 'especes')),
  -- Le compte principal est proposé d'office pour les virements et les chèques.
  principal boolean not null default false,
  -- Ses deux chiffres au départ, le jour où il ajoute le compte.
  depart numeric(14, 2) not null default 0,
  solde_depart numeric(14, 2) not null default 0,
  depart_le date not null default ((now() at time zone 'Africa/Algiers')::date),
  created_at timestamptz not null default now(),
  check (genre = 'banque' or (devise = 'DZD' and not principal))
);
create unique index if not exists comptes_un_principal on public.comptes (user_id) where principal;
create unique index if not exists comptes_une_caisse on public.comptes (user_id) where genre = 'especes';

alter table public.comptes enable row level security;
drop policy if exists "proprietaire" on public.comptes;
create policy "proprietaire" on public.comptes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.comptes;
create policy "sauf_clients" on public.comptes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.comptes from anon, authenticated;
grant select, insert, update, delete on table public.comptes to authenticated;

-- Les mouvements entre ses comptes, et ce qui en sort.
-- versement / retrait / virement : d'un compte à un autre, même devise. achat : des DA vers des devises (recu).
-- depense / pub / pour_moi / frais : de l'argent qui sort d'un compte. pour_moi ne touche pas au solde de la banque.
create table if not exists public.mouvements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  genre text not null check (genre in ('versement', 'retrait', 'virement', 'achat', 'depense', 'pub', 'pour_moi', 'frais')),
  de uuid not null references public.comptes (id) on delete restrict,
  vers uuid references public.comptes (id) on delete restrict,
  montant numeric(14, 2) not null check (montant > 0),
  recu numeric(14, 2) check (recu > 0),
  budget_id uuid references public.budgets (id) on delete set null,
  frais_id uuid references public.frais (id) on delete set null,
  libelle text not null default '' check (char_length(libelle) <= 160),
  created_at timestamptz not null default now(),
  check (de is distinct from vers),
  check (case
    when genre in ('versement', 'retrait', 'virement') then vers is not null and recu is null
    when genre = 'achat' then vers is not null and recu is not null
    else vers is null and recu is null
  end)
);
create index if not exists mouvements_user_date on public.mouvements (user_id, date desc);

alter table public.mouvements enable row level security;
drop policy if exists "proprietaire" on public.mouvements;
create policy "proprietaire" on public.mouvements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.mouvements;
create policy "sauf_clients" on public.mouvements as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.mouvements from anon, authenticated;
grant select, insert, update, delete on table public.mouvements to authenticated;

-- Les soldes de la banque qu'il recopie, compte par compte (le solde de départ est sur le compte).
create table if not exists public.soldes_banque (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  compte_id uuid not null references public.comptes (id) on delete cascade,
  date date not null,
  montant numeric(14, 2) not null,
  created_at timestamptz not null default now()
);
create index if not exists soldes_banque_compte on public.soldes_banque (compte_id, date desc);

alter table public.soldes_banque enable row level security;
drop policy if exists "proprietaire" on public.soldes_banque;
create policy "proprietaire" on public.soldes_banque for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.soldes_banque;
create policy "sauf_clients" on public.soldes_banque as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.soldes_banque from anon, authenticated;
grant select, insert, update, delete on table public.soldes_banque to authenticated;

-- Le compte où arrive un paiement : choisi pour un virement, au dépôt pour un chèque, « Espèces en main » en espèces.
alter table public.paiements add column if not exists compte_id uuid references public.comptes (id) on delete set null;

-- Un mouvement, un solde ou un paiement ne vise que des comptes de la même personne.
create or replace function public.tresorerie_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if tg_table_name = 'mouvements' then
    v_ids := array_remove(array[new.de, new.vers], null);
  elsif tg_table_name = 'soldes_banque' then
    v_ids := array[new.compte_id];
  else
    v_ids := array_remove(array[new.compte_id], null);
  end if;
  if exists (select 1 from unnest(v_ids) i where not exists (select 1 from public.comptes c where c.id = i and c.user_id = new.user_id)) then
    raise exception 'compte introuvable';
  end if;
  return new;
end;
$$;

drop trigger if exists mouvements_comptes on public.mouvements;
create trigger mouvements_comptes before insert or update on public.mouvements
  for each row execute function public.tresorerie_verifier();
drop trigger if exists soldes_banque_compte on public.soldes_banque;
create trigger soldes_banque_compte before insert or update on public.soldes_banque
  for each row execute function public.tresorerie_verifier();
drop trigger if exists paiements_compte on public.paiements;
create trigger paiements_compte before insert or update of compte_id on public.paiements
  for each row execute function public.tresorerie_verifier();

-- « Espèces en main » : créé la première fois qu'on en a besoin, puis toujours le même.
create or replace function public.tresorerie_especes()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.comptes where user_id = (select auth.uid()) and genre = 'especes';
  if v_id is null then
    insert into public.comptes (nom, genre, devise) values ('Espèces en main', 'especes', 'DZD') on conflict do nothing returning id into v_id;
    if v_id is null then
      select id into v_id from public.comptes where user_id = (select auth.uid()) and genre = 'especes';
    end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.tresorerie_especes() from public, anon;
grant execute on function public.tresorerie_especes() to authenticated;
