-- Année où compte une facture et ses paiements, quand elle n'est pas celle de sa date (14/12/2026).
alter table public.factures add column if not exists exercice integer check (exercice between 2000 and 2100);
update public.factures set exercice = 2026 where numero = 'FAC 2027-001';
-- 15/12/2026 : Ahmad corrige, FAC 2027-001 compte en 2027 (déclarée et calculée en 2027).
update public.factures set exercice = 2027 where numero = 'FAC 2027-001';
