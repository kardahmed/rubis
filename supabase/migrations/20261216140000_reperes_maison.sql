-- Repères maison (ligne 7, maquette validée le 15/12/2026) : « Ton coût du planning », par objectif, par résultat et par pays.
-- La clé est celle du repère : « Prospects|prospects|Algérie ». Les repères eux-mêmes ne se rangent pas : ils se recalculent
-- à chaque affichage, sur ce que Rubis a lu chez Meta.
create table if not exists public.reperes_couts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cle text not null check (char_length(cle) between 1 and 200),
  cout numeric(12, 4) not null check (cout > 0),
  modifie_le timestamptz not null default now(),
  primary key (user_id, cle)
);

alter table public.reperes_couts enable row level security;
drop policy if exists "proprietaire" on public.reperes_couts;
create policy "proprietaire" on public.reperes_couts for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.reperes_couts;
create policy "sauf_clients" on public.reperes_couts as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.reperes_couts from anon, authenticated;
grant select, insert, update, delete on table public.reperes_couts to authenticated;
grant all on table public.reperes_couts to service_role;
