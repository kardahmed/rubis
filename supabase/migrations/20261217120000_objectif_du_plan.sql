-- L'objectif d'une campagne rangée après coup peut être celui du plan média, posé à la main (0 : sans objectif,
-- pour une campagne hors plan). Il ne se recalcule alors plus sur ce qu'elle a dépensé : ni à l'import des résultats,
-- ni quand elle s'arrête.
alter table public.campagnes add column if not exists objectif_du_plan boolean not null default false;
