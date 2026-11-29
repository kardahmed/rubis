-- Lot 4 : abonnements annuels des clients (hébergement, nom de domaine, boîtes mail, base de données…).

-- Un abonnement regroupe les éléments d'un client qui se renouvellent à la même date.
create table public.abonnements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  devis_id uuid references public.devis (id) on delete set null,
  echeance date not null,
  created_at timestamptz not null default now()
);
create index abonnements_user_echeance on public.abonnements (user_id, echeance);

create table public.abonnement_elements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  abonnement_id uuid not null references public.abonnements (id) on delete cascade,
  nom text not null check (nom <> ''),
  prix_an integer not null default 0 check (prix_an >= 0),
  cout_an integer not null default 0 check (cout_an >= 0),
  position integer not null default 0
);
create index abonnement_elements_abonnement on public.abonnement_elements (abonnement_id, position);

alter table public.abonnements enable row level security;
alter table public.abonnement_elements enable row level security;

create policy "proprietaire" on public.abonnements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.abonnement_elements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Une facture de renouvellement garde le lien vers son abonnement.
alter table public.factures add column abonnement_id uuid references public.abonnements (id) on delete set null;

create or replace view public.factures_vue with (security_invoker = true) as
select
  f.id, f.user_id, f.numero, f.client_id, f.devis_id, f.date, f.echeance, f.objet, f.mention_tva, f.created_at,
  c.nom as client_nom,
  d.numero as devis_numero,
  t.total,
  p.paye,
  p.timbre,
  (t.total - p.paye) as reste,
  f.abonnement_id
from public.factures f
join public.clients c on c.id = f.client_id
left join public.devis d on d.id = f.devis_id
cross join lateral (
  select coalesce(sum(l.net), 0)::integer as total from public.facture_lignes l where l.facture_id = f.id
) t
cross join lateral (
  select coalesce(sum(x.montant), 0)::integer as paye, coalesce(sum(x.timbre), 0)::integer as timbre
  from public.paiements x where x.facture_id = f.id
) p;

-- Liste des abonnements avec le client, les éléments et les totaux par an.
create view public.abonnements_vue with (security_invoker = true) as
select
  a.id, a.user_id, a.client_id, a.devis_id, a.echeance, a.created_at,
  c.nom as client_nom,
  e.elements,
  e.prix,
  e.cout
from public.abonnements a
join public.clients c on c.id = a.client_id
cross join lateral (
  select
    coalesce(jsonb_agg(jsonb_build_object('nom', x.nom, 'prix_an', x.prix_an, 'cout_an', x.cout_an) order by x.position), '[]'::jsonb) as elements,
    coalesce(sum(x.prix_an), 0)::integer as prix,
    coalesce(sum(x.cout_an), 0)::integer as cout
  from public.abonnement_elements x where x.abonnement_id = a.id
) e;

-- Accepte un devis. S'il porte des paiements annuels, l'abonnement du client est créé avec sa première échéance.
create function public.accepter_devis(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_abonnement uuid;
begin
  select * into v_devis from public.devis where id = p_id;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut = 'accepte' then
    return;
  end if;
  if v_devis.statut = 'refuse' then
    raise exception 'Ce devis a été refusé';
  end if;

  update public.devis set statut = 'accepte', repondu_le = current_date, envoye_le = coalesce(envoye_le, current_date)
  where id = p_id;

  if exists (select 1 from public.devis_annuels where devis_id = p_id)
     and not exists (select 1 from public.abonnements where devis_id = p_id) then
    insert into public.abonnements (client_id, devis_id, echeance)
    values (v_devis.client_id, p_id, coalesce(v_devis.premiere_echeance, (v_devis.date + interval '1 year')::date))
    returning id into v_abonnement;

    insert into public.abonnement_elements (abonnement_id, nom, prix_an, cout_an, position)
    select v_abonnement, nom, prix_an, cout_an, position from public.devis_annuels where devis_id = p_id;
  end if;
end;
$$;

-- Facture de renouvellement : une ligne par élément, puis l'échéance avance d'un an.
create function public.facturer_abonnement(p_id uuid, p_date date, p_echeance date, p_mention text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_abonnement public.abonnements%rowtype;
  v_facture uuid;
begin
  select * into v_abonnement from public.abonnements where id = p_id;
  if v_abonnement.id is null then
    raise exception 'Abonnement introuvable';
  end if;
  if not exists (select 1 from public.abonnement_elements where abonnement_id = p_id) then
    raise exception 'Cet abonnement n’a aucun élément';
  end if;

  insert into public.factures (numero, client_id, date, echeance, objet, mention_tva, abonnement_id)
  values (
    public.prendre_numero('facture'), v_abonnement.client_id, p_date, p_echeance,
    'Renouvellement annuel, échéance du ' || to_char(v_abonnement.echeance, 'DD/MM/YYYY'), coalesce(p_mention, ''), p_id
  )
  returning id into v_facture;

  insert into public.facture_lignes (facture_id, designation, description, quantite, unite, prix_unitaire, brut, remise, net, position)
  select v_facture, nom, 'Renouvellement pour un an', 1, '', prix_an, prix_an, 0, prix_an, position
  from public.abonnement_elements where abonnement_id = p_id;

  update public.abonnements set echeance = (echeance + interval '1 year')::date where id = p_id;
  return v_facture;
end;
$$;
