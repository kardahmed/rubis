-- Attribuer des campagnes de Meta à un client de la LLC (demande d'Ahmad du 30/12/2026) : depuis n'importe quel compte pub, sans
-- plan ni montant, et rien ne change chez Meta. Une campagne n'appartient qu'à un seul client (auto-entreprise ou LLC) : en
-- arrivant ici, elle quitte meta_clients et meta_internes. Elle ne compte que dans la LLC, jamais dans l'auto-entreprise.
begin;

create table if not exists public.llc_meta_campagnes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  meta_campagne_id text not null check (meta_campagne_id ~ '^[0-9]{1,32}$'),
  client_id uuid not null references public.llc_clients (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (user_id, meta_campagne_id)
);
create index if not exists llc_meta_campagnes_client on public.llc_meta_campagnes (client_id);

alter table public.llc_meta_campagnes enable row level security;
drop policy if exists "les miennes" on public.llc_meta_campagnes;
create policy "les miennes" on public.llc_meta_campagnes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.llc_clients c where c.id = client_id and c.user_id = (select auth.uid()))
  );
drop policy if exists "sauf_clients" on public.llc_meta_campagnes;
create policy "sauf_clients" on public.llc_meta_campagnes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_meta_campagnes from anon, authenticated;
grant select, insert, update, delete on table public.llc_meta_campagnes to authenticated;

commit;
