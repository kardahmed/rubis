-- LLC, lot 3 (maquette du 05/12/2026) : la trésorerie de la LLC, à part de la sienne.
-- Ses comptes à l'étranger (en dollars ou en euros) et Stripe, compté comme un compte : le paiement y entre en entier,
-- les frais Stripe en sortent, puis Stripe verse le reste sur la banque. Sur chaque compte, deux chiffres : l'argent de
-- la LLC (ce que Rubis suit) et le solde de la banque (qu'il met à jour) ; la différence est l'écart.
-- « La LLC te verse » : de l'argent d'un compte de la LLC vers un de ses comptes à lui, dans la même devise.

create table if not exists public.llc_comptes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 80),
  banque text not null default '' check (char_length(banque) <= 80),
  devise text not null check (devise in ('USD', 'EUR')),
  genre text not null default 'banque' check (genre in ('banque', 'stripe')),
  -- Les deux chiffres au départ : l'argent de la LLC et le solde de la banque, le jour où il ajoute le compte.
  depart numeric(14, 2) not null default 0 check (depart >= 0),
  solde_depart numeric(14, 2) not null default 0,
  depart_le date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.llc_soldes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  compte_id uuid not null references public.llc_comptes (id) on delete cascade,
  date date not null default current_date,
  montant numeric(14, 2) not null,
  created_at timestamptz not null default now()
);

create table if not exists public.llc_mouvements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null default current_date,
  -- versement : d'un compte de la LLC à un autre (Stripe vers la banque) ; depense : ce que la LLC paie ;
  -- verse : « La LLC te verse », vers un de ses comptes à lui.
  genre text not null check (genre in ('versement', 'depense', 'verse')),
  de uuid not null references public.llc_comptes (id) on delete restrict,
  vers uuid references public.llc_comptes (id) on delete restrict,
  vers_toi uuid references public.comptes (id) on delete restrict,
  montant numeric(14, 2) not null check (montant > 0),
  libelle text not null default '' check (char_length(libelle) <= 160),
  projet_id uuid references public.projets (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint llc_mouvements_genre check (
    (genre = 'versement' and vers is not null and vers <> de and vers_toi is null)
    or (genre = 'depense' and vers is null and vers_toi is null)
    or (genre = 'verse' and vers is null and vers_toi is not null)
  ),
  constraint llc_mouvements_projet check (projet_id is null or genre = 'depense')
);
create index if not exists llc_mouvements_user on public.llc_mouvements (user_id, date desc);
create index if not exists llc_mouvements_vers_toi on public.llc_mouvements (vers_toi) where vers_toi is not null;

-- Le paiement d'une facture de la LLC : le montant entier arrive sur le compte ; les frais (Stripe) en sortent.
create table if not exists public.llc_paiements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  facture_id uuid not null references public.llc_factures (id) on delete restrict,
  compte_id uuid not null references public.llc_comptes (id) on delete restrict,
  mode text not null check (mode in ('stripe', 'virement')),
  date date not null default current_date,
  montant numeric(14, 2) not null check (montant > 0),
  frais numeric(14, 2) not null default 0 check (frais >= 0 and frais < montant),
  created_at timestamptz not null default now()
);
create index if not exists llc_paiements_facture on public.llc_paiements (facture_id);

do $$
declare
  t text;
begin
  foreach t in array array['llc_comptes', 'llc_soldes', 'llc_mouvements', 'llc_paiements'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "proprietaire" on public.%I', t);
    execute format('create policy "proprietaire" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists "sauf_clients" on public.%I', t);
    execute format('create policy "sauf_clients" on public.%I as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()))', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end;
$$;

-- Tout reste chez la même personne, et dans la même devise : un compte de la LLC et le compte où l'argent arrive,
-- le compte d'un paiement et sa facture. Un paiement vise une facture validée, sans dépasser ce qui reste à payer.
create or replace function public.llc_tresorerie_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_devise text;
  v_autre text;
  v_total numeric;
  v_paye numeric;
begin
  if tg_table_name = 'llc_soldes' then
    if not exists (select 1 from public.llc_comptes c where c.id = new.compte_id and c.user_id = new.user_id) then
      raise exception 'compte introuvable';
    end if;
    return new;
  end if;

  if tg_table_name = 'llc_mouvements' then
    select c.devise into v_devise from public.llc_comptes c where c.id = new.de and c.user_id = new.user_id;
    if v_devise is null then
      raise exception 'compte introuvable';
    end if;
    if new.vers is not null then
      select c.devise into v_autre from public.llc_comptes c where c.id = new.vers and c.user_id = new.user_id;
      if v_autre is null then
        raise exception 'compte introuvable';
      end if;
      if v_autre <> v_devise then
        raise exception 'les deux comptes ne sont pas dans la même devise';
      end if;
    end if;
    if new.vers_toi is not null then
      select c.devise into v_autre from public.comptes c where c.id = new.vers_toi and c.user_id = new.user_id;
      if v_autre is null then
        raise exception 'ton compte est introuvable';
      end if;
      if v_autre <> v_devise then
        raise exception 'ton compte n''est pas dans la même devise';
      end if;
    end if;
    if new.projet_id is not null and not exists (select 1 from public.projets p where p.id = new.projet_id and p.user_id = new.user_id) then
      raise exception 'projet introuvable';
    end if;
    return new;
  end if;

  -- llc_paiements
  select f.devise into v_autre from public.llc_factures f where f.id = new.facture_id and f.user_id = new.user_id and f.statut = 'validee';
  if v_autre is null then
    raise exception 'facture introuvable ou pas encore validée';
  end if;
  select c.devise into v_devise from public.llc_comptes c where c.id = new.compte_id and c.user_id = new.user_id;
  if v_devise is null then
    raise exception 'compte introuvable';
  end if;
  if v_devise <> v_autre then
    raise exception 'le compte n''est pas dans la devise de la facture';
  end if;
  select coalesce(sum(round(l.quantite * l.prix, 2)), 0) into v_total from public.llc_lignes l where l.facture_id = new.facture_id;
  select coalesce(sum(p.montant), 0) into v_paye from public.llc_paiements p where p.facture_id = new.facture_id and p.id <> new.id;
  if v_paye + new.montant > v_total then
    raise exception 'le paiement dépasse ce qui reste à payer';
  end if;
  return new;
end;
$$;
drop trigger if exists llc_soldes_controle on public.llc_soldes;
create trigger llc_soldes_controle before insert or update on public.llc_soldes
  for each row execute function public.llc_tresorerie_verifier();
drop trigger if exists llc_mouvements_controle on public.llc_mouvements;
create trigger llc_mouvements_controle before insert or update on public.llc_mouvements
  for each row execute function public.llc_tresorerie_verifier();
drop trigger if exists llc_paiements_controle on public.llc_paiements;
create trigger llc_paiements_controle before insert or update on public.llc_paiements
  for each row execute function public.llc_tresorerie_verifier();
