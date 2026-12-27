-- Les demandes reçues depuis les formulaires d'ahmatkard.com (page « Demandes du site », maquette validée le 27/12/2026).
-- Le site les envoie à Rubis de serveur à serveur : seul le serveur peut en ajouter. Moi, je les lis et je change leur statut.
create table if not exists public.demandes_site (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- La clé donnée par le site à chaque envoi : une demande renvoyée deux fois ne s'enregistre qu'une fois.
  cle uuid not null,
  formulaire text not null check (formulaire in ('contact', 'revenue_audit', 'paid_media', 'team_training', 'coaching')),
  besoin text not null default '' check (char_length(besoin) <= 80),
  nom text not null check (char_length(nom) between 1 and 160),
  societe text not null default '' check (char_length(societe) <= 160),
  email text not null default '' check (char_length(email) <= 254),
  telephone text not null default '' check (char_length(telephone) <= 40),
  message text not null default '' check (char_length(message) <= 4000),
  -- Les autres réponses du formulaire, dans l'ordre : [{ "question": "...", "reponse": "..." }].
  reponses jsonb not null default '[]'::jsonb check (jsonb_typeof(reponses) = 'array'),
  langue text not null default 'fr' check (langue in ('fr', 'en')),
  etat text not null default 'nouvelle' check (etat in ('nouvelle', 'contactee', 'client', 'sans_suite')),
  client_id uuid references public.clients (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, cle)
);
create index if not exists demandes_site_recentes on public.demandes_site (user_id, created_at desc);
create index if not exists demandes_site_client on public.demandes_site (client_id);
alter table public.demandes_site enable row level security;

drop policy if exists "je lis les miennes" on public.demandes_site;
create policy "je lis les miennes" on public.demandes_site for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "je suis les miennes" on public.demandes_site;
create policy "je suis les miennes" on public.demandes_site for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (client_id is null or exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
  );

-- Ce que la personne a écrit ne se modifie pas : seuls le statut et la fiche client changent.
revoke all on table public.demandes_site from anon, authenticated;
grant select on table public.demandes_site to authenticated;
grant update (etat, client_id) on table public.demandes_site to authenticated;
grant select, insert on table public.demandes_site to service_role;
