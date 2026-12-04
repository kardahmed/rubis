-- Rubis devient l'outil central de l'agence, lot 1 : le type de client à trois choix et les réglages de son espace.

-- Type de client : particulier, entreprise ('pro', inchangé) ou agence partenaire.
alter table public.clients drop constraint clients_type_check;
alter table public.clients add constraint clients_type_check check (type in ('pro', 'particulier', 'agence'));

alter table public.clients
  -- Budget Ads : payé d'avance (facture, paiement, puis budget), bon de commande (budget ouvert à l'accord, facturé une fois
  -- consommé), ou compte du client (il paie la plateforme lui-même : ni bon de commande ni budget vendu).
  add column budget_ads text not null default 'avance' check (budget_ads in ('avance', 'bc', 'compte_client')),
  -- Gestion d'un client qui paie sur son propre compte : un montant fixe, ou un pourcentage de ce qu'il dépense.
  add column gestion text check (gestion in ('fixe', 'pourcentage')),
  add column gestion_pct numeric(5, 2) check (gestion_pct > 0 and gestion_pct <= 100),
  -- Ce qu'une agence partenaire crée elle-même dans son plan média : rien, les campagnes, ou tout (ad sets et ads compris).
  add column plan_agence text check (plan_agence in ('rien', 'campagnes', 'tout')),
  -- Ad sets et ads dans l'espace du client : cachés, visibles, ou visibles avec leurs résultats.
  add column voit_adsets text not null default 'caches' check (voit_adsets in ('caches', 'visibles', 'resultats'));

alter table public.clients
  -- La gestion ne se règle que pour un client qui paie sur son propre compte, et le pourcentage que si elle est au pourcentage.
  add constraint clients_gestion_mode check ((budget_ads = 'compte_client') = (gestion is not null)),
  add constraint clients_gestion_pct check (case when gestion = 'pourcentage' then gestion_pct is not null else gestion_pct is null end),
  -- Le réglage du plan média ne concerne qu'une agence partenaire.
  add constraint clients_plan_agence check ((type = 'agence') = (plan_agence is not null)),
  -- Une agence qui crée tout voit toujours ses ad sets et ses ads.
  add constraint clients_voit_tout check (plan_agence is distinct from 'tout' or voit_adsets <> 'caches');
