-- Le suivi du travail client (maquettes validées le 18/12/2026). À l'écran, c'est un « Projet » ; ici, des « missions »,
-- car la table « projets » est celle de mes projets à moi (menu Finances).
-- Un projet appartient à un client, se relie à un devis ou à une facture, et peut-être à un budget Ads (son plan média).
-- Il a son brief, ses pages (Stratégie marketing, Stratégie Ads, Stratégie créatives, Design, ou une page libre), chacune
-- avec son brief, ses détails et ses notes internes, et ses tâches. Rien ne se voit côté client avant d'être publié.
begin;

-- 1. Les projets.
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 120),
  statut text not null default 'en_cours' check (statut in ('en_cours', 'termine')),
  debut date not null,
  fin date,
  devis_id uuid references public.devis (id) on delete set null,
  facture_id uuid references public.factures (id) on delete set null,
  -- Le budget Ads du projet : son plan média et ses campagnes (Media buying).
  budget_id uuid references public.budgets (id) on delete set null,
  -- Brief guidé : { objectif, positionnement, cible, message, livrables }. Visible du client une fois publié.
  brief jsonb not null default '{}'::jsonb check (jsonb_typeof(brief) = 'object'),
  brief_publie_le date,
  -- Objectifs chiffrés : [{ id, label, cible, mesure ('resultats' | 'cout'), resultats }], comparés aux résultats des campagnes.
  objectifs jsonb not null default '[]'::jsonb check (jsonb_typeof(objectifs) = 'array'),
  termine_le date,
  created_at timestamptz not null default now(),
  check (fin is null or fin >= debut)
);
create index if not exists missions_client on public.missions (client_id, debut desc);
create index if not exists missions_user on public.missions (user_id, debut desc);

-- 2. Les pages d'un projet.
create table if not exists public.mission_pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mission_id uuid not null references public.missions (id) on delete cascade,
  genre text not null check (genre in ('marketing', 'ads', 'creatives', 'design', 'libre')),
  titre text not null check (char_length(titre) between 1 and 80),
  ordre smallint not null default 0,
  -- Son brief : { objectif, livrables }, et son échéance.
  brief jsonb not null default '{}'::jsonb check (jsonb_typeof(brief) = 'object'),
  echeance date,
  -- Ses détails : [{ id, genre ('texte' | 'image' | 'fichier' | 'lien'), titre, texte, url }].
  blocs jsonb not null default '[]'::jsonb check (jsonb_typeof(blocs) = 'array'),
  -- Stratégie créatives : les scripts des vidéos. Design : les visuels à faire.
  videos jsonb not null default '[]'::jsonb check (jsonb_typeof(videos) = 'array'),
  visuels jsonb not null default '[]'::jsonb check (jsonb_typeof(visuels) = 'array'),
  -- Jamais côté client.
  notes text not null default '' check (char_length(notes) <= 4000),
  -- Rien : brouillon. Une date : publiée, visible du client.
  publiee_le date,
  -- Le lien sans compte de la page (pour le designer) : rien tant qu'il n'est pas créé.
  partage text unique check (partage is null or partage ~ '^[A-Za-z0-9_-]{20,64}$'),
  created_at timestamptz not null default now()
);
create index if not exists mission_pages_mission on public.mission_pages (mission_id, ordre);

-- 3. Les tâches d'un projet (rattachées au brief quand page_id est vide).
create table if not exists public.mission_taches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mission_id uuid not null references public.missions (id) on delete cascade,
  page_id uuid references public.mission_pages (id) on delete set null,
  titre text not null check (char_length(titre) between 1 and 120),
  date date not null,
  responsable text not null default 'moi' check (responsable in ('moi', 'client')),
  etat text not null default 'afaire' check (etat in ('afaire', 'encours', 'attente', 'fait')),
  -- Étape clé : visible du client, dans son planning.
  cle boolean not null default false,
  fait_le timestamptz,
  -- Quand le client marque sa tâche faite : son message et ses fichiers ([{ nom, url }]).
  reponse text not null default '' check (char_length(reponse) <= 2000),
  reponse_fichiers jsonb not null default '[]'::jsonb check (jsonb_typeof(reponse_fichiers) = 'array'),
  faite_par_client boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists mission_taches_mission on public.mission_taches (mission_id, date);
create index if not exists mission_taches_user on public.mission_taches (user_id, date);

-- 4. Cohérence : le client est à moi ; le devis, la facture et le budget sont ceux de ce client.
create or replace function public.missions_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'client introuvable';
  end if;
  if new.devis_id is not null and not exists (select 1 from public.devis d where d.id = new.devis_id and d.client_id = new.client_id) then
    raise exception 'devis introuvable';
  end if;
  if new.facture_id is not null and not exists (select 1 from public.factures f where f.id = new.facture_id and f.client_id = new.client_id) then
    raise exception 'facture introuvable';
  end if;
  if new.budget_id is not null and not exists (select 1 from public.budgets b where b.id = new.budget_id and b.client_id = new.client_id) then
    raise exception 'budget introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists missions_coherence on public.missions;
create trigger missions_coherence before insert or update of client_id, devis_id, facture_id, budget_id, user_id on public.missions
  for each row execute function public.missions_verifier();

-- Une page est celle d'un de mes projets.
create or replace function public.mission_pages_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.missions m where m.id = new.mission_id and m.user_id = new.user_id) then
    raise exception 'projet introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists mission_pages_coherence on public.mission_pages;
create trigger mission_pages_coherence before insert or update of mission_id, user_id on public.mission_pages
  for each row execute function public.mission_pages_verifier();

-- Une tâche est celle d'un de mes projets, et sa page est une page de ce projet.
create or replace function public.mission_taches_verifier()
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
drop trigger if exists mission_taches_coherence on public.mission_taches;
create trigger mission_taches_coherence before insert or update of mission_id, page_id, user_id on public.mission_taches
  for each row execute function public.mission_taches_verifier();

-- 5. Accès : à moi seul ; jamais aux comptes clients, qui passent par les fonctions « espace_… ».
do $$
declare
  t text;
begin
  foreach t in array array['missions', 'mission_pages', 'mission_taches'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "proprietaire" on public.%I', t);
    execute format('create policy "proprietaire" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists "sauf_clients" on public.%I', t);
    execute format('create policy "sauf_clients" on public.%I as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()))', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end;
$$;

-- 6. Côté client : ses projets, sans rien de ce qui n'est pas publié, sans notes internes, sans mes tâches.
-- L'avancement compte toutes les tâches ; le client ne voit que les siennes et les étapes clés.
create or replace function public.espace_projets_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('projets', coalesce(jsonb_agg(p order by p.debut desc, p.nom), '[]'::jsonb))
  from (
    select
      m.id, m.nom, m.statut, m.debut, m.fin, m.termine_le, m.budget_id,
      (select d.numero from public.devis d where d.id = m.devis_id) as devis,
      (select d.date from public.devis d where d.id = m.devis_id) as devis_date,
      (select d.repondu_le from public.devis d where d.id = m.devis_id and d.statut = 'accepte') as devis_accepte_le,
      (select f.numero from public.factures f where f.id = m.facture_id) as facture,
      (select count(*) from public.mission_taches t where t.mission_id = m.id and t.etat = 'fait') as fait,
      (select count(*) from public.mission_taches t where t.mission_id = m.id) as total,
      case when m.brief_publie_le is not null then m.brief end as brief,
      case when m.brief_publie_le is not null then m.objectifs else '[]'::jsonb end as objectifs,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', pg.id, 'genre', pg.genre, 'titre', pg.titre, 'ordre', pg.ordre, 'publiee_le', pg.publiee_le,
          'brief', pg.brief, 'echeance', pg.echeance, 'blocs', pg.blocs, 'videos', pg.videos, 'visuels', pg.visuels
        ) order by pg.ordre, pg.created_at)
        from public.mission_pages pg
        where pg.mission_id = m.id and pg.publiee_le is not null
      ), '[]'::jsonb) as pages,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id, 'titre', t.titre, 'date', t.date, 'etat', t.etat, 'cle', t.cle, 'responsable', t.responsable,
          'fait_le', t.fait_le, 'reponse', case when t.responsable = 'client' then t.reponse else '' end,
          'reponse_fichiers', case when t.responsable = 'client' then t.reponse_fichiers else '[]'::jsonb end
        ) order by t.date, t.created_at)
        from public.mission_taches t
        where t.mission_id = m.id and (t.responsable = 'client' or t.cle)
      ), '[]'::jsonb) as taches
    from public.missions m
    where m.client_id = p_client
  ) p;
$$;
revoke all on function public.espace_projets_de(uuid) from public, anon, authenticated;

-- Le compte client connecté : ses projets.
create or replace function public.espace_projets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_projets_de(e.client_id) from public.espaces e where e.user_id = (select auth.uid());
$$;
revoke all on function public.espace_projets() from public, anon;
grant execute on function public.espace_projets() to authenticated;

-- Le client marque sa tâche faite, avec un message et des fichiers s'il veut. Rend de quoi me prévenir.
create or replace function public.espace_tache_faite(p_tache uuid, p_reponse text, p_fichiers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
  v record;
  v_fichiers jsonb := coalesce(p_fichiers, '[]'::jsonb);
begin
  select e.client_id into v_client from public.espaces e where e.user_id = (select auth.uid());
  if v_client is null then
    raise exception 'Votre espace est introuvable';
  end if;
  select t.id, t.etat, t.responsable, t.titre, m.id as mission, m.nom as projet, m.user_id as proprio, c.nom as client
    into v
    from public.mission_taches t
    join public.missions m on m.id = t.mission_id
    join public.clients c on c.id = m.client_id
    where t.id = p_tache and m.client_id = v_client;
  if not found or v.responsable <> 'client' then
    raise exception 'Cette tâche est introuvable';
  end if;
  if jsonb_typeof(v_fichiers) <> 'array' or jsonb_array_length(v_fichiers) > 10
    or exists (
      select 1 from jsonb_array_elements(v_fichiers) f(x)
      where jsonb_typeof(f.x) <> 'object' or coalesce(f.x ->> 'url', '') !~ '^https://' or char_length(f.x ->> 'url') > 500
        or char_length(coalesce(f.x ->> 'nom', '')) > 200
    ) then
    raise exception 'Fichiers non valides';
  end if;
  if v.etat <> 'fait' then
    update public.mission_taches
      set etat = 'fait', fait_le = now(), reponse = left(coalesce(btrim(p_reponse), ''), 2000), reponse_fichiers = v_fichiers, faite_par_client = true
      where id = p_tache;
  end if;
  return jsonb_build_object('proprio', v.proprio, 'client', v.client, 'titre', v.titre, 'mission', v.mission, 'projet', v.projet, 'deja', v.etat = 'fait');
end;
$$;
revoke all on function public.espace_tache_faite(uuid, text, jsonb) from public, anon;
grant execute on function public.espace_tache_faite(uuid, text, jsonb) to authenticated;

-- La page partagée avec le designer (proposition 3), par son lien sans compte : son brief, ses visuels, sa charte.
-- Jamais les notes internes ni les tâches.
create or replace function public.projet_partage(p_jeton text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'projet', m.nom, 'client', c.nom, 'titre', p.titre, 'genre', p.genre, 'brief', p.brief,
    'echeance', p.echeance, 'blocs', p.blocs, 'visuels', p.visuels
  )
  from public.mission_pages p
  join public.missions m on m.id = p.mission_id
  join public.clients c on c.id = m.client_id
  where p_jeton ~ '^[A-Za-z0-9_-]{20,64}$' and p.partage = p_jeton;
$$;
revoke all on function public.projet_partage(text) from public;
grant execute on function public.projet_partage(text) to anon, authenticated;

-- 7. La vue client de sa fiche lit aussi ses projets.
create or replace function public.espace_vue(p_client uuid, p_quoi text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case p_quoi
    when 'moi' then public.espace_moi_de(c.id)
    when 'ads' then public.espace_ads_de(c.id)
    when 'demandes' then public.espace_demandes_de(c.id)
    when 'devis' then public.espace_devis_de(c.id)
    when 'factures' then public.espace_factures_de(c.id)
    when 'abonnements' then public.espace_abonnements_de(c.id)
    when 'emetteur' then public.espace_emetteur_de(c.id)
    when 'projets' then public.espace_projets_de(c.id)
  end
  from public.clients c
  where c.id = p_client and c.user_id = (select auth.uid());
$$;
revoke all on function public.espace_vue(uuid, text) from public, anon;
grant execute on function public.espace_vue(uuid, text) to authenticated;

commit;
