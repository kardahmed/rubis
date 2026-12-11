-- Services rangés par activité (maquette validée le 10/12/2026) : code = code activité + numéro, par ex. 020306-01.
alter table public.services add column if not exists code text not null default '';

-- Les services existants prennent leur code ; deux noms deviennent plus généraux.
update public.services set code = '020306-01' where nom = 'Budget Ads' and code = '';
update public.services set code = '020306-06' where nom = 'Frais de gestion' and code = '';
update public.services set code = '020301-01' where nom = 'Préparation éditoriale' and code = '';
update public.services set code = '020301-02', nom = 'Tournage' where nom like 'Tournage%' and code = '';
update public.services set code = '020301-03' where nom = 'Montage et postproduction' and code = '';
update public.services set code = '020301-04', nom = 'Conception graphique', description = 'Visuels, stand, signalétique' where nom like 'Conception graphique%' and code = '';
update public.services set code = '020301-06' where nom = 'Coordination et livraison' and code = '';

-- Les nouveaux services de la liste validée, prix à fixer.
insert into public.services (user_id, code, nom, description, prix)
select s.user_id, n.code, n.nom, n.description, 0
from (select distinct user_id from public.services) s
cross join (values
  ('020306-02', 'Gestion des campagnes Meta', ''),
  ('020306-03', 'Gestion des campagnes Google', ''),
  ('020306-04', 'Gestion des campagnes TikTok et Snapchat', ''),
  ('020306-05', 'Mise en place du tracking', 'Pixel, CAPI, conversions'),
  ('020301-05', 'Pack Reels mensuel', ''),
  ('020307-01', 'Recherche et sélection d’influenceurs', ''),
  ('020307-02', 'Campagne d’influence', ''),
  ('020307-03', 'Suivi et rapport d’influence', ''),
  ('020309-01', 'Audit des comptes publicitaires', ''),
  ('020309-02', 'Rapport de performance mensuel', ''),
  ('020309-03', 'Tableau de bord sur mesure', ''),
  ('020310-01', 'Stratégie marketing et plan média', ''),
  ('020310-02', 'Planning média', ''),
  ('020310-03', 'Automatisation et tunnel de vente', ''),
  ('020310-04', 'Accompagnement mensuel', '')
) as n(code, nom, description)
where not exists (select 1 from public.services x where x.user_id = s.user_id and x.code = n.code);

select code, nom, prix from public.services order by code, nom;
