-- Facture de la LLC : remise sur le total (08/12/2026), en % ou en montant dans la devise de la facture.
alter table public.llc_factures add column if not exists remise_type text check (remise_type in ('pct', 'montant'));
alter table public.llc_factures add column if not exists remise_valeur numeric(14, 2) not null default 0 check (remise_valeur >= 0);
