-- Outil central de l'agence, lot 4 : les résultats et la vie d'une campagne.

-- Résultats par ad, arrivés par l'import d'un fichier : le cumul à la date du fichier.
-- Le dépensé est dans la devise du compte pub, puis ramené au dollar avec le taux du compte.
alter table public.ads
  add column resultat integer not null default 0 check (resultat >= 0),
  add column depense numeric(14, 2) not null default 0 check (depense >= 0),
  add column depense_usd numeric(12, 2) not null default 0 check (depense_usd >= 0),
  add column resultats_au date;

-- Une campagne se lance, se met en pause, s'arrête. « Arrêter et relancer » en crée une nouvelle,
-- qui garde le lien vers celle qu'elle remplace.
alter table public.campagnes
  add column lancee_le date,
  add column arretee_le date,
  add column relance_de uuid references public.campagnes (id) on delete set null;
