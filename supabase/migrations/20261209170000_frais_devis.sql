-- Lot 5 (09/12/2026) : un frais se lie au devis, même avant la facture.
alter table public.mouvements add column if not exists devis_id uuid references public.devis (id) on delete set null;
create index if not exists mouvements_devis on public.mouvements (devis_id) where devis_id is not null;
select count(*) from public.mouvements where devis_id is not null;
