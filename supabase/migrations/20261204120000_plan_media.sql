-- Outil central de l'agence, lot 3 : le plan média.
-- Mes comptes pub et mes coûts de la période (par compte et par objectif), mes limites par plateforme,
-- puis les campagnes liées à un budget, leurs ad sets et leurs ads.
-- Les budgets pub et les coûts sont en dollars. Rien de tout cela n'est montré à un client.

-- Mes limites par plateforme : { "Meta": [ad sets par campagne, ads par ad set], … } ; null = pas de limite.
alter table public.profil
  add column limites_ads jsonb not null default
    '{"Meta":[null,50],"TikTok":[999,50],"Google Ads":[20000,50],"Snapchat":[250,100],"LinkedIn":[2000,100],"YouTube":[20000,50]}'::jsonb;

-- Mes comptes pub. Un compte dans une autre devise porte son taux : combien d'unités de cette devise pour 1 dollar.
create table public.comptes_pub (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (nom <> ''),
  plateforme text not null check (plateforme <> ''),
  devise text not null default 'Dollar' check (devise <> ''),
  taux_dollar numeric(14, 4) check (taux_dollar > 0),
  -- Compte d'un client qui paie la pub lui-même (vide : le compte est à moi).
  client_id uuid references public.clients (id) on delete restrict,
  ferme_le date,
  created_at timestamptz not null default now(),
  unique (user_id, nom)
);

-- Mes coûts de la période, en dollars : par compte, par objectif et par trimestre (« 2026-T4 »).
-- cpm : le coût est pour mille impressions ; sinon il est par résultat.
create table public.couts_periode (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  compte_id uuid not null references public.comptes_pub (id) on delete cascade,
  objectif text not null check (objectif <> ''),
  trimestre text not null check (trimestre ~ '^[0-9]{4}-T[1-4]$'),
  cout numeric(12, 4) not null check (cout > 0),
  unique (compte_id, objectif, trimestre)
);

-- Une campagne du plan média, liée à un budget (bon de commande ou budget payé d'avance).
create table public.campagnes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  budget_id uuid not null references public.budgets (id) on delete restrict,
  -- Numéro d'ordre dans son budget, repris à la fin de son nom.
  ordre integer not null check (ordre >= 1),
  -- Nom composé : numéro du budget, date, plateforme, objectif, numéro d'ordre.
  nom text not null check (nom <> ''),
  plateforme text not null check (plateforme <> ''),
  objectif text not null check (objectif <> ''),
  zone text not null default '',
  compte_id uuid not null references public.comptes_pub (id) on delete restrict,
  -- CBO : le budget est sur la campagne. ABO : il est sur chaque ad set, et la campagne fait le total.
  mode text not null default 'cbo' check (mode in ('cbo', 'abo')),
  budget_usd numeric(12, 2) not null default 0 check (budget_usd >= 0),
  -- Coût de la période retenu pour cette campagne, et objectif calculé avec lui.
  cout numeric(12, 4) not null check (cout > 0),
  cpm boolean not null default false,
  objectif_calcule integer not null default 0 check (objectif_calcule >= 0),
  -- La date de fin est une date prévue : elle n'arrête rien.
  debut date,
  fin date,
  etat text not null default 'alancer' check (etat in ('alancer', 'encours', 'pause', 'terminee')),
  created_at timestamptz not null default now(),
  unique (budget_id, ordre),
  check (fin is null or debut is null or fin >= debut)
);
create index campagnes_budget on public.campagnes (budget_id, ordre);

create table public.adsets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  campagne_id uuid not null references public.campagnes (id) on delete cascade,
  ordre integer not null check (ordre >= 1),
  ciblage text not null default '',
  -- En ABO seulement : le budget et l'objectif calculé de l'ad set.
  budget_usd numeric(12, 2) check (budget_usd >= 0),
  objectif_calcule integer check (objectif_calcule >= 0),
  created_at timestamptz not null default now(),
  unique (campagne_id, ordre)
);

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  adset_id uuid not null references public.adsets (id) on delete cascade,
  ordre integer not null check (ordre >= 1),
  -- Lien de destination : un site web (avec ses UTM), WhatsApp, un autre lien, ou aucun.
  lien_type text not null default 'aucun' check (lien_type in ('site', 'whatsapp', 'autre', 'aucun')),
  lien_url text not null default '',
  -- Créatif : son dossier dans Drive, et son statut.
  drive_url text not null default '',
  creatif text not null default 'afournir' check (creatif in ('afournir', 'recu', 'valide')),
  created_at timestamptz not null default now(),
  unique (adset_id, ordre)
);

alter table public.comptes_pub enable row level security;
alter table public.couts_periode enable row level security;
alter table public.campagnes enable row level security;
alter table public.adsets enable row level security;
alter table public.ads enable row level security;

create policy "proprietaire" on public.comptes_pub for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.couts_periode for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.campagnes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.adsets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "proprietaire" on public.ads for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on table public.comptes_pub, public.couts_periode, public.campagnes, public.adsets, public.ads from anon, authenticated;
grant select, insert, update, delete on table public.comptes_pub, public.couts_periode, public.campagnes, public.adsets, public.ads to authenticated;
