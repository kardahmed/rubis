-- Une campagne déjà terminée, entrée à la main (maquette validée par Ahmad le 17/12/2026).
-- TikTok, Snapchat, Google… : Rubis ne les lit pas, et les campagnes de juin 2026 de Benzamia y ont tourné sans passer par lui.
-- Elle entre « Terminée » dans le plan du budget, avec ses vraies dates et ses vrais chiffres.
-- « passee » : elle a été entrée après coup. Elle seule peut se retirer du plan une fois terminée.
-- « nom_plateforme » : son nom sur la plateforme, tel qu'il est écrit là-bas (le nom Rubis, lui, se compose tout seul).
alter table public.campagnes
  add column if not exists passee boolean not null default false,
  add column if not exists nom_plateforme text not null default '' check (length(nom_plateforme) <= 300);
