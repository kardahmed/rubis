-- Coût du dollar (demandé le 06/12/2026) : ce que lui coûte un dollar, pour compter en DA ses propres frais
-- (« Mes frais »). Le taux du dollar, lui, reste celui de ses refacturations aux clients et de ses projets.
alter table public.profil add column if not exists cout_dollar numeric(10, 2);
alter table public.profil drop constraint if exists profil_cout_dollar_check;
alter table public.profil add constraint profil_cout_dollar_check check (cout_dollar is null or cout_dollar > 0);
