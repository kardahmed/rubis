-- Groupes de sociétés : un client (une société) peut appartenir à un groupe. Les factures restent au nom de la société.
create table public.groupes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (nom <> ''),
  created_at timestamptz not null default now(),
  unique (user_id, nom)
);

alter table public.groupes enable row level security;
create policy "proprietaire" on public.groupes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on table public.groupes from anon;
grant select, insert, update, delete on table public.groupes to authenticated;

alter table public.clients add column groupe_id uuid references public.groupes (id) on delete set null;
create index clients_groupe on public.clients (groupe_id);

-- Range un client dans un groupe, désigné par son nom : le groupe est créé s'il n'existe pas.
-- Un nom vide sort le client de son groupe. Les groupes restés vides sont supprimés.
create function public.ranger_client(p_client uuid, p_groupe text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_nom text := btrim(coalesce(p_groupe, ''));
  v_groupe uuid;
begin
  if v_nom <> '' then
    select id into v_groupe from public.groupes where lower(nom) = lower(v_nom) limit 1;
    if v_groupe is null then
      insert into public.groupes (nom) values (left(v_nom, 120)) returning id into v_groupe;
    end if;
  end if;
  update public.clients set groupe_id = v_groupe where id = p_client;
  if not found then
    raise exception 'Client introuvable';
  end if;
  delete from public.groupes g where not exists (select 1 from public.clients c where c.groupe_id = g.id);
  return v_groupe;
end;
$$;

revoke execute on function public.ranger_client(uuid, text) from public, anon;
grant execute on function public.ranger_client(uuid, text) to authenticated;
