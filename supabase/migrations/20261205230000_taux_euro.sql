-- LLC, lot 4 (maquette du 05/12/2026) : un projet reçoit l'argent des deux entreprises. Les euros de la LLC
-- (et de ses sorties) sont comptés en DA au taux de l'euro de « Mes informations », comme les dollars.
alter table public.profil
  add column if not exists taux_euro numeric(12, 2) check (taux_euro is null or taux_euro > 0);
