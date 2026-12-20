-- Le suivi des vidéos, des visuels et des pages d'un projet (maquette validée le 20/12/2026) : le journal de chacun, daté
-- (ajout, changement de statut ou de date, report, réattribution à un autre projet, arrivée, annulation, commentaire), avec
-- la raison écrite. Un élément reporté, réattribué ou annulé reste dans son projet d'origine : le journal garde la trace.
-- Jamais côté client : aucune fonction « espace_… » ni le lien du designer ne lit cette table.
begin;

create table if not exists public.mission_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mission_id uuid not null references public.missions (id) on delete cascade,
  page_id uuid references public.mission_pages (id) on delete cascade,
  -- La vidéo ou le visuel visé (son identifiant dans la page) ; vide : la page entière.
  element text check (element is null or element ~ '^[A-Za-z0-9_-]{1,40}$'),
  quoi text not null check (quoi in ('ajout', 'statut', 'date', 'report', 'reattribution', 'arrivee', 'annulation', 'commentaire')),
  -- Ce qui change (une date, un statut, le projet quitté ou rejoint) et la raison ou le commentaire.
  avant text not null default '' check (char_length(avant) <= 200),
  apres text not null default '' check (char_length(apres) <= 200),
  texte text not null default '' check (char_length(texte) <= 2000),
  le timestamptz not null default now()
);
create index if not exists mission_journal_page on public.mission_journal (page_id, element, le desc);
create index if not exists mission_journal_mission on public.mission_journal (mission_id, le desc);
create index if not exists mission_journal_user on public.mission_journal (user_id);

-- Une ligne du journal est celle d'un de mes projets, et sa page est une page de ce projet.
create or replace function public.mission_journal_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.missions m where m.id = new.mission_id and m.user_id = new.user_id) then
    raise exception 'projet introuvable';
  end if;
  if new.page_id is not null and not exists (select 1 from public.mission_pages p where p.id = new.page_id and p.mission_id = new.mission_id) then
    raise exception 'page introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists mission_journal_coherence on public.mission_journal;
create trigger mission_journal_coherence before insert or update of mission_id, page_id, user_id on public.mission_journal
  for each row execute function public.mission_journal_verifier();

-- Accès : à moi seul, comme les projets ; jamais aux comptes clients.
alter table public.mission_journal enable row level security;
drop policy if exists "proprietaire" on public.mission_journal;
create policy "proprietaire" on public.mission_journal for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.mission_journal;
create policy "sauf_clients" on public.mission_journal as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.mission_journal from anon, authenticated;
grant select, insert, update, delete on table public.mission_journal to authenticated;
grant all on table public.mission_journal to service_role;

commit;
