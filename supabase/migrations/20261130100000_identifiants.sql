-- Identifiants légaux, comme sur les factures déjà émises :
-- pour un client entreprise, le NIS, le registre du commerce et l'article d'imposition (en plus du NIF) ;
-- pour le prestataire, le NIN.

alter table public.clients
  add column nis text not null default '',
  add column rc text not null default '',
  add column article_imposition text not null default '';

alter table public.profil add column nin text not null default '';
