-- Lot 3 : factures et paiements.

create table public.factures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero text not null,
  client_id uuid not null references public.clients (id) on delete restrict,
  devis_id uuid references public.devis (id) on delete set null,
  date date not null default current_date,
  echeance date not null,
  objet text not null default '',
  mention_tva text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, numero)
);
create index factures_user_date on public.factures (user_id, date desc);
create index factures_devis on public.factures (devis_id);

create table public.facture_lignes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  facture_id uuid not null references public.factures (id) on delete cascade,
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
create index facture_lignes_facture on public.facture_lignes (facture_id, position);

-- Paiements reçus : virement, chèque ou espèces. Tout paiement enregistré compte dans le chiffre d'affaires à déclarer.
create table public.paiements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  facture_id uuid not null references public.factures (id) on delete cascade,
  date date not null default current_date,
  libelle text not null default '',
  mode text not null check (mode in ('virement', 'cheque', 'especes')),
  montant integer not null check (montant > 0),
  -- Droit de timbre, payé par le client en plus du montant pour un paiement en espèces.
  timbre integer not null default 0 check (timbre >= 0),
  cheque_numero text not null default '',
  cheque_banque text not null default '',
  cheque_date date,
  -- Chemin de l'image jointe : chèque, reçu signé ou avis de virement.
  justificatif text not null default '',
  created_at timestamptz not null default now()
);
create index paiements_facture on public.paiements (facture_id, date);
create index paiements_user_date on public.paiements (user_id, date desc);

alter table public.factures enable row level security;
alter table public.facture_lignes enable row level security;
alter table public.paiements enable row level security;

create policy "proprietaire" on public.factures for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.facture_lignes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.paiements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Crée une facture avec son numéro et ses lignes, en une seule fois : la série ne peut pas avoir de trou.
create function public.creer_facture(p_facture jsonb, p_lignes jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if jsonb_array_length(coalesce(p_lignes, '[]'::jsonb)) = 0 then
    raise exception 'Une facture a au moins une ligne';
  end if;

  insert into public.factures (numero, client_id, devis_id, date, echeance, objet, mention_tva)
  values (
    public.prendre_numero('facture'),
    (p_facture ->> 'client_id')::uuid,
    nullif(p_facture ->> 'devis_id', '')::uuid,
    (p_facture ->> 'date')::date,
    (p_facture ->> 'echeance')::date,
    coalesce(p_facture ->> 'objet', ''),
    coalesce(p_facture ->> 'mention_tva', '')
  )
  returning id into v_id;

  insert into public.facture_lignes
    (facture_id, service_id, designation, description, quantite, unite, prix_unitaire, remise_type, remise_valeur, brut, remise, net, position)
  select v_id, x.service_id, x.designation, coalesce(x.description, ''), x.quantite, coalesce(x.unite, ''), x.prix_unitaire,
         x.remise_type, coalesce(x.remise_valeur, 0), x.brut, x.remise, x.net, x.position
  from jsonb_to_recordset(p_lignes) as x(
    service_id uuid, designation text, description text, quantite numeric, unite text, prix_unitaire integer,
    remise_type text, remise_valeur numeric, brut integer, remise integer, net integer, position integer
  );

  return v_id;
end;
$$;

-- Liste des factures avec le client, le devis d'origine et les montants : total, déjà payé, timbre, reste.
create view public.factures_vue with (security_invoker = true) as
select
  f.id, f.user_id, f.numero, f.client_id, f.devis_id, f.date, f.echeance, f.objet, f.mention_tva, f.created_at,
  c.nom as client_nom,
  d.numero as devis_numero,
  t.total,
  p.paye,
  p.timbre,
  (t.total - p.paye) as reste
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

-- Journal des encaissements : chaque paiement avec sa facture et son client.
create view public.paiements_vue with (security_invoker = true) as
select p.*, f.numero as facture_numero, f.client_id, c.nom as client_nom
from public.paiements p
join public.factures f on f.id = p.facture_id
join public.clients c on c.id = f.client_id;

-- Les devis indiquent maintenant leur facture.
create or replace view public.devis_vue with (security_invoker = true) as
select
  d.*,
  c.nom as client_nom,
  coalesce((select sum(l.net) from public.devis_lignes l where l.devis_id = d.id), 0)::integer as total,
  coalesce((select sum(a.prix_an) from public.devis_annuels a where a.devis_id = d.id), 0)::integer as total_annuel,
  (select f.id from public.factures f where f.devis_id = d.id order by f.created_at limit 1) as facture_id,
  (select f.numero from public.factures f where f.devis_id = d.id order by f.created_at limit 1) as facture_numero
from public.devis d
join public.clients c on c.id = d.client_id;
