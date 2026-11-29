-- Lot 2 : devis.

-- Prend le prochain numéro d'une série (devis ou facture) et avance le compteur de « Mes informations ».
create function public.prendre_numero(p_serie text)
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
  else
    raise exception 'Série inconnue : %', p_serie;
  end if;
  if v_numero is null then
    raise exception 'Personne n’est connecté';
  end if;
  return v_prefixe || lpad(v_numero::text, 3, '0');
end;
$$;

create table public.devis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero text not null,
  client_id uuid not null references public.clients (id) on delete restrict,
  date date not null default current_date,
  valable_jusqu date,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'envoye', 'accepte', 'refuse')),
  acompte_pct integer not null default 50 check (acompte_pct between 0 and 100),
  -- Première échéance des paiements annuels (un an après le devis par défaut).
  premiere_echeance date,
  mention_tva text not null default '',
  envoye_le date,
  repondu_le date,
  created_at timestamptz not null default now(),
  unique (user_id, numero)
);
create index devis_user_date on public.devis (user_id, date desc);

-- Lignes : les montants (brut, remise, net) sont calculés par l'application et enregistrés tels quels.
create table public.devis_lignes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  devis_id uuid not null references public.devis (id) on delete cascade,
  service_id uuid references public.services (id) on delete set null,
  designation text not null check (designation <> ''),
  description text not null default '',
  quantite numeric(10, 2) not null default 1 check (quantite > 0),
  unite text not null default '',
  prix_unitaire integer not null default 0 check (prix_unitaire >= 0),
  remise_type text check (remise_type in ('pct', 'da')),
  remise_valeur numeric(12, 2) not null default 0 check (remise_valeur >= 0),
  brut integer not null default 0,
  remise integer not null default 0,
  net integer not null default 0,
  position integer not null default 0
);
create index devis_lignes_devis on public.devis_lignes (devis_id, position);

-- Paiements annuels proposés avec le devis (hébergement, nom de domaine…).
create table public.devis_annuels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  devis_id uuid not null references public.devis (id) on delete cascade,
  nom text not null check (nom <> ''),
  prix_an integer not null default 0 check (prix_an >= 0),
  cout_an integer not null default 0 check (cout_an >= 0),
  position integer not null default 0
);
create index devis_annuels_devis on public.devis_annuels (devis_id, position);

alter table public.devis enable row level security;
alter table public.devis_lignes enable row level security;
alter table public.devis_annuels enable row level security;

create policy "proprietaire" on public.devis for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.devis_lignes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.devis_annuels for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Crée un devis (avec son numéro) ou met à jour un devis encore ouvert, lignes et paiements annuels compris.
create function public.enregistrer_devis(p_id uuid, p_devis jsonb, p_lignes jsonb, p_annuels jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_statut text;
begin
  if v_id is null then
    insert into public.devis (numero, client_id, date, valable_jusqu, acompte_pct, premiere_echeance, mention_tva)
    values (
      public.prendre_numero('devis'),
      (p_devis ->> 'client_id')::uuid,
      (p_devis ->> 'date')::date,
      nullif(p_devis ->> 'valable_jusqu', '')::date,
      coalesce((p_devis ->> 'acompte_pct')::integer, 50),
      nullif(p_devis ->> 'premiere_echeance', '')::date,
      coalesce(p_devis ->> 'mention_tva', '')
    )
    returning id into v_id;
  else
    select statut into v_statut from public.devis where id = v_id;
    if v_statut is null then
      raise exception 'Devis introuvable';
    end if;
    if v_statut in ('accepte', 'refuse') then
      raise exception 'Ce devis est clos, il ne se modifie plus';
    end if;
    update public.devis set
      client_id = (p_devis ->> 'client_id')::uuid,
      date = (p_devis ->> 'date')::date,
      valable_jusqu = nullif(p_devis ->> 'valable_jusqu', '')::date,
      acompte_pct = coalesce((p_devis ->> 'acompte_pct')::integer, 50),
      premiere_echeance = nullif(p_devis ->> 'premiere_echeance', '')::date
    where id = v_id;
    delete from public.devis_lignes where devis_id = v_id;
    delete from public.devis_annuels where devis_id = v_id;
  end if;

  insert into public.devis_lignes
    (devis_id, service_id, designation, description, quantite, unite, prix_unitaire, remise_type, remise_valeur, brut, remise, net, position)
  select v_id, x.service_id, x.designation, coalesce(x.description, ''), x.quantite, coalesce(x.unite, ''), x.prix_unitaire,
         x.remise_type, coalesce(x.remise_valeur, 0), x.brut, x.remise, x.net, x.position
  from jsonb_to_recordset(coalesce(p_lignes, '[]'::jsonb)) as x(
    service_id uuid, designation text, description text, quantite numeric, unite text, prix_unitaire integer,
    remise_type text, remise_valeur numeric, brut integer, remise integer, net integer, position integer
  );

  insert into public.devis_annuels (devis_id, nom, prix_an, cout_an, position)
  select v_id, x.nom, x.prix_an, coalesce(x.cout_an, 0), x.position
  from jsonb_to_recordset(coalesce(p_annuels, '[]'::jsonb)) as x(nom text, prix_an integer, cout_an integer, position integer);

  return v_id;
end;
$$;

-- Liste des devis avec le client et les totaux.
create view public.devis_vue with (security_invoker = true) as
select
  d.*,
  c.nom as client_nom,
  coalesce((select sum(l.net) from public.devis_lignes l where l.devis_id = d.id), 0)::integer as total,
  coalesce((select sum(a.prix_an) from public.devis_annuels a where a.devis_id = d.id), 0)::integer as total_annuel
from public.devis d
join public.clients c on c.id = d.client_id;
