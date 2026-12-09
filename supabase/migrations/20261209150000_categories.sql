-- Catégories des sorties (validées le 09/12/2026) : projets clients, agence, toi, Sadaka.
alter table public.mouvements add column if not exists categorie text;
alter table public.mouvements drop constraint if exists mouvements_categorie;
alter table public.mouvements add constraint mouvements_categorie check (categorie is null or categorie in (
  'pub', 'production', 'deplacements', 'hebergement', 'repas', 'tenue', 'sous_traitance',
  'local', 'studio', 'logiciels', 'domaines', 'internet', 'energie', 'frais_banque', 'frais_change', 'formation', 'impots',
  'pris_pour_moi', 'famille', 'proches', 'vie_courante',
  'sadaka'
));

-- Les sorties déjà saisies, rangées d'après leur libellé.
update public.mouvements set categorie = case
  when libelle ilike 'sadaka%' then 'sadaka'
  when libelle ilike '%budget ads%' or genre = 'pub' then 'pub'
  when libelle ilike 'production%' then 'production'
  when libelle ilike 'h_tel%' then 'hebergement'
  when libelle ilike 'transport%' then 'deplacements'
  when libelle ilike 'diner%' or libelle ilike 'd_ner%' or libelle ilike 'consommation%' then 'repas'
  when libelle ilike 'costume%' then 'tenue'
  when genre = 'pour_moi' then 'pris_pour_moi'
  else categorie end
where categorie is null;
