-- Les campagnes de Meta que j'ai attribuées à moi (interne) : comptées en dépense, jamais facturées.
create table if not exists public.meta_internes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  meta_campagne_id text not null check (meta_campagne_id ~ '^[0-9]{1,32}$'),
  cree_le timestamptz not null default now(),
  primary key (user_id, meta_campagne_id)
);
alter table public.meta_internes enable row level security;
drop policy if exists "les miennes" on public.meta_internes;
create policy "les miennes" on public.meta_internes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.meta_internes to authenticated;
