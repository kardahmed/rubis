-- Les audiences de mes comptes Meta, lues par Rubis, chacune rattachée (par moi) à un client.
-- Un compte pub peut être commun à plusieurs clients : une agence ne voit que les audiences rattachées à ses clients.
create table if not exists public.meta_audiences (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  nom text not null default '',
  -- site, interactions, liste, similaire, autre ; le sous-type tel que Meta le donne.
  type text not null default 'autre',
  sous_type text not null default '',
  taille_basse bigint,
  taille_haute bigint,
  etat text not null default '',
  pret boolean not null default true,
  maj_le timestamptz,
  client_id uuid references public.clients (id) on delete set null,
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists meta_audiences_compte on public.meta_audiences (user_id, compte_id);
create index if not exists meta_audiences_client on public.meta_audiences (client_id);

-- Les audiences enregistrées dans Meta : en lecture seule (Meta ne laisse pas une autre application en créer).
create table if not exists public.meta_audiences_enregistrees (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9]{1,32}$'),
  compte_id text not null,
  nom text not null default '',
  ciblage jsonb not null default '{}',
  vu_le timestamptz not null default now(),
  primary key (user_id, id)
);

-- Mes ciblages enregistrés dans Rubis : les réglages d'audience d'un ad set, sous un nom, pour un client.
create table if not exists public.ciblages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 120),
  client_id uuid references public.clients (id) on delete cascade,
  audience jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists ciblages_client on public.ciblages (client_id);

alter table public.meta_comptes add column if not exists audiences_lues_le timestamptz;

alter table public.meta_audiences enable row level security;
alter table public.meta_audiences_enregistrees enable row level security;
alter table public.ciblages enable row level security;
do $$
declare t text;
begin
  foreach t in array array['meta_audiences', 'meta_audiences_enregistrees', 'ciblages'] loop
    execute format('drop policy if exists "proprietaire" on public.%I', t);
    execute format('create policy "proprietaire" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists "sauf_clients" on public.%I', t);
    execute format('create policy "sauf_clients" on public.%I as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()))', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;
grant select on table public.meta_audiences, public.meta_audiences_enregistrees to authenticated;
grant update (client_id) on table public.meta_audiences to authenticated;
grant select, insert, delete on table public.ciblages to authenticated;

-- Un rattachement ne vise qu'un de mes clients.
create or replace function public.meta_audiences_client_verifier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.client_id is not null and not exists (select 1 from public.clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'Ce client est introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists meta_audiences_client_verifier on public.meta_audiences;
create trigger meta_audiences_client_verifier before insert or update of client_id on public.meta_audiences
  for each row execute function public.meta_audiences_client_verifier();
drop trigger if exists ciblages_client_verifier on public.ciblages;
create trigger ciblages_client_verifier before insert or update of client_id on public.ciblages
  for each row execute function public.meta_audiences_client_verifier();

-- L'agence : les audiences et les ciblages rattachés à un de ses clients, rien d'autre (ni compte, ni identifiant Meta).
create or replace function public.espace_agence_audiences(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cl as (select public.espace_client_agence(p_client) as id)
  select jsonb_build_object(
    'audiences', coalesce((
      select jsonb_agg(jsonb_build_object('nom', a.nom, 'type', a.type, 'taille_basse', a.taille_basse, 'taille_haute', a.taille_haute) order by a.nom)
      from public.meta_audiences a join cl on cl.id = a.client_id
      where a.pret
    ), '[]'::jsonb),
    'ciblages', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'nom', g.nom, 'audience', g.audience) order by g.nom)
      from public.ciblages g join cl on cl.id = g.client_id
    ), '[]'::jsonb)
  );
$$;
revoke execute on function public.espace_agence_audiences(uuid) from public, anon;
grant execute on function public.espace_agence_audiences(uuid) to authenticated;
