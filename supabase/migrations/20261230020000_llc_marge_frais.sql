-- Fiche d'un client de la LLC (demande d'Ahmad du 30/12/2026) : sa marge et ses frais de transaction, en %, 0 par défaut.
-- Ce qui lui est facturé sur la dépense pub : dépense × (1 + marge) × (1 + frais de transaction). Vu par Ahmad seul.
-- Son moyen de paiement peut rester non renseigné : Ahmad le règle dans la fiche.
begin;

alter table public.llc_clients add column if not exists marge_pct numeric(7,2) not null default 0;
alter table public.llc_clients add column if not exists frais_pct numeric(7,2) not null default 0;
alter table public.llc_clients drop constraint if exists llc_clients_marge_pct_check;
alter table public.llc_clients add constraint llc_clients_marge_pct_check check (marge_pct >= 0 and marge_pct <= 1000);
alter table public.llc_clients drop constraint if exists llc_clients_frais_pct_check;
alter table public.llc_clients add constraint llc_clients_frais_pct_check check (frais_pct >= 0 and frais_pct <= 100);
alter table public.llc_clients alter column paiement drop not null;

commit;
