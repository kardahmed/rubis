-- Envoi automatique des publications (maquette validée le 31/12/2026) : Rubis publie lui-même, à la date et à l'heure, les
-- publications organiques laissées en « Automatique », sur la page Facebook et le compte Instagram du client.
-- Une ligne par publication et par plateforme : où en est son envoi. Elle sert de verrou (une seule tentative en cours ou
-- réussie à la fois : jamais deux fois le même post), de reprise (ce que Meta a déjà rendu : le conteneur Instagram, la
-- vidéo envoyée) et de trace (le post, son lien, ou la raison de l'échec).
begin;

create table if not exists public.publication_envois (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mission_id uuid not null references public.missions (id) on delete cascade,
  page_id uuid not null references public.mission_pages (id) on delete cascade,
  -- La publication (son identifiant dans la page) et où elle part.
  publication text not null check (publication ~ '^[A-Za-z0-9_-]{1,40}$'),
  plateforme text not null check (plateforme in ('instagram', 'facebook')),
  prevu_le timestamptz not null,
  etat text not null default 'encours' check (etat in ('encours', 'ok', 'echec', 'annule')),
  -- Où en est la tentative : rien d'envoyé, le média chez Meta, la publication demandée.
  etape text not null default 'depart' check (etape in ('depart', 'media', 'publication')),
  -- Ce que Meta a rendu en chemin (l'identifiant du conteneur, de la vidéo, des photos).
  objets jsonb not null default '{}'::jsonb check (jsonb_typeof(objets) = 'object'),
  essais integer not null default 0,
  -- La tentative en cours appartient à un seul passage à la fois, pour quelques minutes.
  verrou_le timestamptz,
  debut timestamptz not null default now(),
  fin timestamptz,
  post_id text not null default '' check (char_length(post_id) <= 120),
  lien text not null default '' check (char_length(lien) <= 500),
  erreur text not null default '' check (char_length(erreur) <= 500)
);
-- Jamais deux tentatives en cours ou réussies pour la même publication, sur la même plateforme, à la même heure prévue
-- (une publication reprogrammée à une autre heure est un nouvel envoi).
create unique index if not exists publication_envois_un on public.publication_envois (page_id, publication, plateforme, prevu_le) where etat in ('encours', 'ok');
create index if not exists publication_envois_page on public.publication_envois (page_id, publication, debut desc);
create index if not exists publication_envois_encours on public.publication_envois (prevu_le) where etat = 'encours';
create index if not exists publication_envois_user on public.publication_envois (user_id);
create index if not exists publication_envois_mission on public.publication_envois (mission_id);

-- Je lis, le serveur écrit, aucun compte client n'entre (comme les lectures de Meta).
alter table public.publication_envois enable row level security;
drop policy if exists "proprietaire" on public.publication_envois;
create policy "proprietaire" on public.publication_envois for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.publication_envois;
create policy "sauf_clients" on public.publication_envois as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.publication_envois from anon, authenticated;
grant select on table public.publication_envois to authenticated;
grant select, insert, update, delete on table public.publication_envois to service_role;

-- Noter le résultat sur la publication elle-même (publiée, son jour, le lien du post) sans réécrire toute la page : seule
-- cette publication change, d'un seul geste, même si je suis en train d'en modifier une autre. Réservé au serveur.
create or replace function public.publication_noter(p_page uuid, p_publication text, p_champs jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_champs is null or jsonb_typeof(p_champs) <> 'object' then
    return false;
  end if;
  update public.mission_pages p
     set publications = (
       select coalesce(jsonb_agg(case when e.v ->> 'id' = p_publication then e.v || p_champs else e.v end order by e.o), '[]'::jsonb)
         from jsonb_array_elements(p.publications) with ordinality as e(v, o)
     )
   where p.id = p_page
     and exists (select 1 from jsonb_array_elements(p.publications) as x(v) where x.v ->> 'id' = p_publication);
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke all on function public.publication_noter(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.publication_noter(uuid, text, jsonb) to service_role;

commit;
