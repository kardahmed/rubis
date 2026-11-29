-- Lot 1 : mes informations, clients, catalogue de services.
-- Chaque ligne appartient à la personne connectée ; les règles RLS ne laissent voir et modifier que ses lignes.

-- Mes informations : une seule ligne par personne.
create table public.profil (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nom text not null default '',
  activite text not null default '',
  adresse text not null default '',
  telephone text not null default '',
  email text not null default '',
  nif text not null default '',
  carte_numero text not null default '',
  carte_valide date,
  -- Activités de la carte auto-entrepreneur : [{ "nom": "...", "code": "..." }]. La première sert à la déclaration.
  activites jsonb not null default '[]'::jsonb,
  banque text not null default '',
  rib text not null default '',
  ordre_cheque text not null default '',
  -- Droit de timbre sur les paiements en espèces, en % : jusqu'à 30 000 DA, de 30 001 à 100 000 DA, au-delà.
  timbre_1 numeric(5, 2) not null default 1,
  timbre_2 numeric(5, 2) not null default 1.5,
  timbre_3 numeric(5, 2) not null default 2,
  prefixe_devis text not null default ('DEV ' || to_char(now(), 'YYYY') || '-'),
  prochain_devis integer not null default 1 check (prochain_devis >= 1),
  prefixe_facture text not null default ('FAC ' || to_char(now(), 'YYYY') || '-'),
  prochain_facture integer not null default 1 check (prochain_facture >= 1),
  mention_tva text not null default 'TVA non applicable, régime de l’auto-entrepreneur (IFU)',
  validite_jours integer not null default 30 check (validite_jours >= 0),
  acompte_pct integer not null default 50 check (acompte_pct between 0 and 100),
  delai_jours integer not null default 15 check (delai_jours >= 0),
  alerte_jours integer not null default 30 check (alerte_jours >= 0),
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null default 'pro' check (type in ('pro', 'particulier')),
  nom text not null check (nom <> ''),
  nif text not null default '',
  contact text not null default '',
  adresse text not null default '',
  telephone text not null default '',
  email text not null default '',
  created_at timestamptz not null default now()
);
create index clients_user_nom on public.clients (user_id, nom);

-- Montants en dinars entiers.
create table public.services (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (nom <> ''),
  description text not null default '',
  prix integer not null default 0 check (prix >= 0),
  facturation text not null default 'forfait' check (facturation in ('forfait', 'mois')),
  created_at timestamptz not null default now()
);
create index services_user_nom on public.services (user_id, nom);

-- Éléments annuels d'un service (hébergement, nom de domaine, boîtes mail…) : prix client et coût, par an.
create table public.service_elements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  nom text not null check (nom <> ''),
  prix_an integer not null default 0 check (prix_an >= 0),
  cout_an integer not null default 0 check (cout_an >= 0),
  position integer not null default 0
);
create index service_elements_service on public.service_elements (service_id, position);

alter table public.profil enable row level security;
alter table public.clients enable row level security;
alter table public.services enable row level security;
alter table public.service_elements enable row level security;

create policy "proprietaire" on public.profil for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.clients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.services for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.service_elements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
