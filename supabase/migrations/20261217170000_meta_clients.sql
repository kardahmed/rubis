-- Rattacher une campagne de Meta à un client, sans bon de commande (Ahmad, 17/12/2026, choix « Sans bon de commande ») :
-- elle va chez ce client, sans montant ni plan, et rien ne change chez Meta. Elle sort des « Non attribuées ».
create table if not exists public.meta_clients (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  meta_campagne_id text not null check (meta_campagne_id ~ '^[0-9]{1,32}$'),
  client_id uuid not null references public.clients (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (user_id, meta_campagne_id)
);
create index if not exists meta_clients_client on public.meta_clients (client_id);
alter table public.meta_clients enable row level security;
drop policy if exists "les miennes" on public.meta_clients;
create policy "les miennes" on public.meta_clients for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
  );
grant select, insert, update, delete on public.meta_clients to authenticated;
