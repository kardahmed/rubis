-- Lot 6 : les clients d'une agence partenaire. Ce sont ses clients finaux : ils ne voient pas Rubis.
-- Chacun est une fiche rangée sous l'agence, avec ses accès, ses bons de commande, ses plans média et ses campagnes.
alter table public.clients
  add column if not exists agence_id uuid references public.clients (id) on delete restrict,
  -- Qui l'a ajouté : l'agence, dans son espace, ou moi.
  add column if not exists ajoute_par_agence boolean not null default false;
create index if not exists clients_agence on public.clients (agence_id) where agence_id is not null;

-- Un client d'agence n'est jamais lui-même une agence, ni sa propre agence.
alter table public.clients drop constraint if exists clients_agence_type;
alter table public.clients add constraint clients_agence_type check (agence_id is null or (type <> 'agence' and agence_id <> id));

-- L'agence d'un client est bien une agence partenaire, à moi. Une agence qui a des clients reste une agence.
create or replace function public.verifier_agence_client()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.agence_id is not null and not exists (
    select 1 from public.clients a where a.id = new.agence_id and a.type = 'agence' and a.user_id = new.user_id
  ) then
    raise exception 'Cette agence est introuvable';
  end if;
  if tg_op = 'UPDATE' and old.type = 'agence' and new.type <> 'agence'
    and exists (select 1 from public.clients c where c.agence_id = new.id) then
    raise exception 'Cette agence a des clients : elle reste une agence';
  end if;
  return new;
end;
$$;
drop trigger if exists clients_agence_verifiee on public.clients;
create trigger clients_agence_verifiee
  before insert or update of agence_id, user_id, type on public.clients
  for each row execute function public.verifier_agence_client();
