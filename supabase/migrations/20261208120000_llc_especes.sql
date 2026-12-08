-- LLC : le paiement en espèces (08/12/2026). Un compte « Espèces » de la LLC, et le mode Espèces
-- pour ses clients, ses factures et ses paiements.
alter table public.llc_comptes drop constraint if exists llc_comptes_genre_check;
alter table public.llc_comptes add constraint llc_comptes_genre_check check (genre in ('banque', 'stripe', 'especes'));
alter table public.llc_paiements drop constraint if exists llc_paiements_mode_check;
alter table public.llc_paiements add constraint llc_paiements_mode_check check (mode in ('stripe', 'virement', 'especes'));
alter table public.llc_factures drop constraint if exists llc_factures_paiement_check;
alter table public.llc_factures add constraint llc_factures_paiement_check check (paiement in ('stripe', 'virement', 'especes'));
alter table public.llc_clients drop constraint if exists llc_clients_paiement_check;
alter table public.llc_clients add constraint llc_clients_paiement_check check (paiement in ('stripe', 'virement', 'especes'));
