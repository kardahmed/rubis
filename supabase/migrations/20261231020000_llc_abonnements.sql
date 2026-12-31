-- LLC, abonnements (demande d'Ahmad du 31/12/2026, « tout en LLC aussi ») : comme ceux de l'auto-entreprise, les éléments d'un
-- client de la LLC qui se renouvellent à la même date (hébergement, nom de domaine, boîtes mail…), dans la devise de l'abonnement.
-- Refacturer crée une facture de la LLC en brouillon, une ligne par élément, et avance l'échéance d'un an ; si ce brouillon est
-- supprimé, l'échéance revient d'un an en arrière.
begin;

create table if not exists public.llc_abonnements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.llc_clients (id) on delete cascade,
  devise text not null default 'USD' check (devise in ('USD', 'EUR')),
  echeance date not null,
  created_at timestamptz not null default now()
);
create index if not exists llc_abonnements_user_echeance on public.llc_abonnements (user_id, echeance);

create table if not exists public.llc_abonnement_elements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  abonnement_id uuid not null references public.llc_abonnements (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 160),
  -- Ce que le client paie par an, et ce que ça coûte à la LLC par an, dans la devise de l'abonnement.
  prix_an numeric(14, 2) not null default 0 check (prix_an >= 0),
  cout_an numeric(14, 2) not null default 0 check (cout_an >= 0),
  position integer not null default 0
);
create index if not exists llc_abonnement_elements_abonnement on public.llc_abonnement_elements (abonnement_id, position);

alter table public.llc_abonnements enable row level security;
drop policy if exists "proprietaire" on public.llc_abonnements;
create policy "proprietaire" on public.llc_abonnements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_abonnements;
create policy "sauf_clients" on public.llc_abonnements as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_abonnements from anon, authenticated;
grant select, insert, update, delete on table public.llc_abonnements to authenticated;

alter table public.llc_abonnement_elements enable row level security;
drop policy if exists "proprietaire" on public.llc_abonnement_elements;
create policy "proprietaire" on public.llc_abonnement_elements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_abonnement_elements;
create policy "sauf_clients" on public.llc_abonnement_elements as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_abonnement_elements from anon, authenticated;
grant select, insert, update, delete on table public.llc_abonnement_elements to authenticated;

-- Un abonnement vise un client de la même personne ; un élément, un abonnement de la même personne.
create or replace function public.llc_abonnements_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.llc_clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'client introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists llc_abonnements_controle on public.llc_abonnements;
create trigger llc_abonnements_controle before insert or update on public.llc_abonnements
  for each row execute function public.llc_abonnements_verifier();

create or replace function public.llc_abonnement_elements_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.llc_abonnements a where a.id = new.abonnement_id and a.user_id = new.user_id) then
    raise exception 'abonnement introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists llc_abonnement_elements_controle on public.llc_abonnement_elements;
create trigger llc_abonnement_elements_controle before insert or update on public.llc_abonnement_elements
  for each row execute function public.llc_abonnement_elements_verifier();

-- Les abonnements qu'une facture de la LLC renouvelle.
alter table public.llc_factures add column if not exists refacture uuid[];

-- Refacturer : une facture en brouillon pour un client et une devise, une ligne par élément (sa période en anglais), puis les
-- échéances avancent d'un an.
create or replace function public.llc_facturer_abonnements(p_ids uuid[], p_date date, p_echeance date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_nombre int;
  v_clients int;
  v_devises int;
  v_client uuid;
  v_devise text;
  v_paiement text;
  v_facture uuid;
begin
  select count(*), count(distinct client_id), count(distinct devise), min(client_id::text)::uuid, min(devise)
    into v_nombre, v_clients, v_devises, v_client, v_devise
  from public.llc_abonnements where id = any(p_ids) and user_id = (select auth.uid());
  if v_nombre = 0 or v_nombre <> cardinality(p_ids) then
    raise exception 'abonnement introuvable';
  end if;
  if v_clients > 1 then
    raise exception 'une facture ne porte qu’un seul client';
  end if;
  if v_devises > 1 then
    raise exception 'une facture ne porte qu’une seule devise';
  end if;
  if not exists (select 1 from public.llc_abonnement_elements e where e.abonnement_id = any(p_ids)) then
    raise exception 'ces abonnements n’ont aucun élément';
  end if;
  select coalesce(c.paiement, 'stripe') into v_paiement from public.llc_clients c where c.id = v_client;
  insert into public.llc_factures (client_id, date, echeance, devise, paiement, objet, refacture)
    values (v_client, p_date, p_echeance, v_devise, v_paiement, 'Annual renewal', p_ids)
    returning id into v_facture;
  insert into public.llc_lignes (facture_id, position, designation, detail, quantite, prix)
    select v_facture,
      (row_number() over (order by a.echeance, a.id, e.position) - 1)::int,
      e.nom,
      'From ' || to_char(a.echeance, 'FMMonth FMDD, YYYY') || ' to ' || to_char((a.echeance + interval '1 year')::date, 'FMMonth FMDD, YYYY'),
      1,
      e.prix_an
    from public.llc_abonnements a
    join public.llc_abonnement_elements e on e.abonnement_id = a.id
    where a.id = any(p_ids);
  update public.llc_abonnements set echeance = (echeance + interval '1 year')::date where id = any(p_ids);
  return v_facture;
end;
$$;
revoke all on function public.llc_facturer_abonnements(uuid[], date, date) from public, anon;
grant execute on function public.llc_facturer_abonnements(uuid[], date, date) to authenticated;

-- Un brouillon de renouvellement supprimé : les échéances qu'il avait avancées reviennent d'un an en arrière.
create or replace function public.llc_factures_brouillon_refacture()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.statut = 'brouillon' and old.refacture is not null then
    update public.llc_abonnements set echeance = (echeance - interval '1 year')::date
    where id = any(old.refacture) and user_id = old.user_id;
  end if;
  return old;
end;
$$;
drop trigger if exists llc_factures_brouillon_refacture on public.llc_factures;
create trigger llc_factures_brouillon_refacture before delete on public.llc_factures
  for each row execute function public.llc_factures_brouillon_refacture();

commit;
