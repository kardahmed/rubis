-- Mode de paiement attendu d'un client (vide : tous les modes sont proposés sur ses factures).
alter table public.clients
  add column mode_paiement text check (mode_paiement in ('cheque', 'virement', 'especes'));

-- Article d'imposition de l'auto-entrepreneur, repris avec ses autres identifiants en tête des devis et factures.
alter table public.profil
  add column article_imposition text not null default '';
