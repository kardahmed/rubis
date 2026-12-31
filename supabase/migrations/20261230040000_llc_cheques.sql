-- Moyen de paiement sur chaque encaissement (demande d'Ahmad du 30/12/2026) : la LLC encaisse aussi par chèque, avec le numéro,
-- la banque et la photo du chèque (le même scan que l'auto-entreprise). Chaque encaissement garde son propre moyen.
begin;

alter table public.llc_paiements drop constraint if exists llc_paiements_mode_check;
alter table public.llc_paiements add constraint llc_paiements_mode_check check (mode in ('stripe', 'virement', 'especes', 'cheque'));
alter table public.llc_paiements add column if not exists cheque_numero text not null default '';
alter table public.llc_paiements add column if not exists cheque_banque text not null default '';
alter table public.llc_paiements add column if not exists justificatif text not null default '';
alter table public.llc_paiements drop constraint if exists llc_paiements_cheque_longueurs;
alter table public.llc_paiements add constraint llc_paiements_cheque_longueurs
  check (char_length(cheque_numero) <= 40 and char_length(cheque_banque) <= 80 and char_length(justificatif) <= 300);

commit;
