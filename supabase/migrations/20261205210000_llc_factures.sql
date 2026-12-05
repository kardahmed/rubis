-- LLC, lot 2 (maquette du 05/12/2026) : ses factures, en dollars ou en euros, payées par Stripe ou par virement,
-- numérotées à part (INV 2026-001…) et envoyées en anglais. Pas de droit de timbre. Une facture va à un projet
-- (l'agence d'office, comme pour l'auto-entreprise).

-- Sa propre série de numéros : le début (« INV 2026- ») et le prochain numéro, comme pour l'auto-entreprise.
alter table public.llc add column if not exists prefixe text not null default ('INV ' || to_char(now(), 'YYYY') || '-') check (char_length(prefixe) between 1 and 20);
alter table public.llc add column if not exists prochain integer not null default 1 check (prochain between 1 and 999999);

create table if not exists public.llc_factures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.llc_clients (id) on delete restrict,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'validee')),
  -- Le numéro arrive à la validation : un brouillon n'en a pas.
  numero text check (char_length(numero) <= 40),
  date date not null default current_date,
  echeance date not null default (current_date + 15),
  devise text not null default 'USD' check (devise in ('USD', 'EUR')),
  paiement text not null default 'stripe' check (paiement in ('stripe', 'virement')),
  -- Le lien de paiement Stripe, qu'il copie depuis Stripe (en attendant que Stripe soit relié).
  lien_stripe text not null default '' check (char_length(lien_stripe) <= 500),
  objet text not null default '' check (char_length(objet) <= 240),
  projet_id uuid references public.projets (id) on delete set null,
  validee_le timestamptz,
  created_at timestamptz not null default now(),
  constraint llc_factures_numero_statut check ((statut = 'brouillon') = (numero is null)),
  constraint llc_factures_echeance check (echeance >= date)
);
create unique index if not exists llc_factures_numero on public.llc_factures (user_id, numero) where numero is not null;
create index if not exists llc_factures_user on public.llc_factures (user_id, date desc);

create table if not exists public.llc_lignes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  facture_id uuid not null references public.llc_factures (id) on delete cascade,
  position integer not null default 0,
  designation text not null check (char_length(designation) between 1 and 240),
  detail text not null default '' check (char_length(detail) <= 240),
  quantite numeric(12, 2) not null default 1 check (quantite > 0),
  prix numeric(14, 2) not null default 0 check (prix >= 0)
);
create index if not exists llc_lignes_facture on public.llc_lignes (facture_id, position);

alter table public.llc_factures enable row level security;
drop policy if exists "proprietaire" on public.llc_factures;
create policy "proprietaire" on public.llc_factures for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_factures;
create policy "sauf_clients" on public.llc_factures as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_factures from anon, authenticated;
grant select, insert, update, delete on table public.llc_factures to authenticated;

alter table public.llc_lignes enable row level security;
drop policy if exists "proprietaire" on public.llc_lignes;
create policy "proprietaire" on public.llc_lignes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_lignes;
create policy "sauf_clients" on public.llc_lignes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_lignes from anon, authenticated;
grant select, insert, update, delete on table public.llc_lignes to authenticated;

-- Une facture vise un client et un projet de la même personne. Une fois validée, elle ne change plus,
-- sauf son projet (un repère pour lui, rien ne change sur la facture), et elle ne se supprime plus.
create or replace function public.llc_factures_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.statut = 'validee' then
      raise exception 'facture validée : elle ne se supprime plus';
    end if;
    return old;
  end if;
  if not exists (select 1 from public.llc_clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'client introuvable';
  end if;
  if new.projet_id is not null and not exists (select 1 from public.projets p where p.id = new.projet_id and p.user_id = new.user_id) then
    raise exception 'projet introuvable';
  end if;
  if tg_op = 'UPDATE' and old.statut = 'validee' and (
    new.statut, new.numero, new.client_id, new.date, new.echeance, new.devise, new.paiement, new.lien_stripe, new.objet, new.user_id, new.validee_le
  ) is distinct from (
    old.statut, old.numero, old.client_id, old.date, old.echeance, old.devise, old.paiement, old.lien_stripe, old.objet, old.user_id, old.validee_le
  ) then
    raise exception 'facture validée : seul son projet peut changer';
  end if;
  return new;
end;
$$;
drop trigger if exists llc_factures_controle on public.llc_factures;
create trigger llc_factures_controle before insert or update or delete on public.llc_factures
  for each row execute function public.llc_factures_verifier();

-- Les lignes ne bougent que sur un brouillon de la même personne.
create or replace function public.llc_lignes_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ligne public.llc_lignes;
begin
  v_ligne := case when tg_op = 'DELETE' then old else new end;
  if not exists (select 1 from public.llc_factures f where f.id = v_ligne.facture_id and f.user_id = v_ligne.user_id and f.statut = 'brouillon') then
    -- Une facture supprimée emporte ses lignes : seul un brouillon peut l'être.
    if tg_op = 'DELETE' and not exists (select 1 from public.llc_factures f where f.id = v_ligne.facture_id) then
      return old;
    end if;
    raise exception 'facture validée ou introuvable : ses lignes ne changent plus';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists llc_lignes_controle on public.llc_lignes;
create trigger llc_lignes_controle before insert or update or delete on public.llc_lignes
  for each row execute function public.llc_lignes_verifier();

-- Valider : le numéro suivant de la série de la LLC, sans trou (« INV 2026- » + 007).
create or replace function public.llc_valider_facture(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_facture public.llc_factures;
  v_prefixe text;
  v_numero integer;
  v_texte text;
begin
  select * into v_facture from public.llc_factures where id = p_id and user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'facture introuvable';
  end if;
  if v_facture.statut <> 'brouillon' then
    raise exception 'facture déjà validée';
  end if;
  if not exists (select 1 from public.llc_lignes l where l.facture_id = p_id) then
    raise exception 'facture sans ligne';
  end if;
  update public.llc set prochain = prochain + 1
    where user_id = (select auth.uid())
    returning prefixe, prochain - 1 into v_prefixe, v_numero;
  if v_numero is null then
    raise exception 'informations de la LLC manquantes';
  end if;
  v_texte := v_prefixe || lpad(v_numero::text, 3, '0');
  update public.llc_factures set statut = 'validee', numero = v_texte, validee_le = now() where id = p_id;
  return v_texte;
end;
$$;
revoke all on function public.llc_valider_facture(uuid) from public, anon;
grant execute on function public.llc_valider_facture(uuid) to authenticated;
