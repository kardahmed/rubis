-- Outil central de l'agence, lot 5 : les espaces clients.
-- Un client a son propre compte. Ce compte porte la marque « client », posée à sa création (il ne peut pas la changer).
-- Un compte client ne lit et n'écrit AUCUNE table directement : tout ce qu'il voit passe par les fonctions « espace_… »,
-- qui ne rendent que ce qui le concerne, sans coût, sans compte pub, sans taux, sans part gardée ni marge.

-- Vrai quand la personne connectée est un client.
create function public.est_client()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'rubis', '') = 'client';
$$;
revoke execute on function public.est_client() from public, anon;
grant execute on function public.est_client() to authenticated;

-- Toutes les tables existantes se ferment aux comptes clients, en plus de leurs règles habituelles.
do $$
declare
  t record;
begin
  for t in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format(
      'create policy "sauf_clients" on public.%I as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()))',
      t.relname
    );
  end loop;
end;
$$;

-- L'espace d'un client : son compte, et l'invitation qui y mène.
create table public.espaces (
  client_id uuid primary key references public.clients (id) on delete cascade,
  -- Moi : le propriétaire de la fiche client.
  gerant uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Le compte du client, créé à l'invitation.
  user_id uuid not null unique references auth.users (id) on delete cascade,
  email text not null check (email <> ''),
  -- Lien d'invitation : l'empreinte de son jeton (jamais le jeton), et jusqu'à quand il marche.
  jeton text unique,
  jeton_jusqua timestamptz,
  invite_le timestamptz not null default now(),
  -- Première connexion : le jour où le client a choisi son mot de passe.
  connecte_le timestamptz
);

alter table public.espaces enable row level security;
create policy "gerant" on public.espaces for all to authenticated
  using (gerant = (select auth.uid()) and not (select public.est_client()))
  with check (
    gerant = (select auth.uid()) and not (select public.est_client())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
  );
revoke all on table public.espaces from anon, authenticated;
grant select, insert, update, delete on table public.espaces to authenticated;

-- Plateformes demandées au client (il ne voit que celles-ci), et le tracking que je teste moi-même.
alter table public.clients
  add column plateformes text[] not null default '{}',
  add column tracking_ok_le date;

-- Partage des accès, plateforme par plateforme : le client dit « C'est fait », puis je confirme « Accès reçu ».
create table public.acces_plateformes (
  client_id uuid not null references public.clients (id) on delete cascade,
  plateforme text not null check (plateforme <> ''),
  fait_le date,
  recu_le date,
  primary key (client_id, plateforme)
);

alter table public.acces_plateformes enable row level security;
create policy "gerant" on public.acces_plateformes for all to authenticated
  using (not (select public.est_client()) and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
  with check (not (select public.est_client()) and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())));
revoke all on table public.acces_plateformes from anon, authenticated;
grant select, insert, update, delete on table public.acces_plateformes to authenticated;

-- Mes identifiants de partenaire par plateforme, et les étapes montrées au client pour partager ses accès.
alter table public.profil
  add column partenaires jsonb not null default '{}'::jsonb;

-- ---------- Ce que voit le client ----------

-- Ses informations, mon nom et mes coordonnées, les étapes de partage, et où en sont ses accès.
create function public.espace_moi()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'client', jsonb_build_object(
      'id', c.id, 'type', c.type, 'nom', c.nom, 'nif', c.nif, 'nis', c.nis, 'rc', c.rc,
      'article_imposition', c.article_imposition, 'contact', c.contact, 'adresse', c.adresse,
      'telephone', c.telephone, 'email', c.email, 'budget_ads', c.budget_ads, 'voit_adsets', c.voit_adsets,
      'plateformes', to_jsonb(c.plateformes), 'tracking_ok_le', c.tracking_ok_le
    ),
    'agence', (
      select jsonb_build_object('nom', p.nom, 'telephone', p.telephone, 'email', p.email, 'partenaires', p.partenaires)
      from public.profil p where p.user_id = c.user_id
    ),
    'acces', coalesce((
      select jsonb_agg(jsonb_build_object('plateforme', a.plateforme, 'fait_le', a.fait_le, 'recu_le', a.recu_le))
      from public.acces_plateformes a where a.client_id = c.id
    ), '[]'::jsonb)
  )
  from public.espaces e
  join public.clients c on c.id = e.client_id
  where e.user_id = (select auth.uid());
$$;

-- Le client dit « C'est fait » pour une plateforme qui lui est demandée.
create function public.espace_acces_fait(p_plateforme text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
begin
  select e.client_id into v_client
    from public.espaces e join public.clients c on c.id = e.client_id
    where e.user_id = (select auth.uid()) and p_plateforme = any (c.plateformes);
  if v_client is null then
    raise exception 'Cette plateforme ne vous est pas demandée';
  end if;
  insert into public.acces_plateformes (client_id, plateforme, fait_le)
    values (v_client, p_plateforme, current_date)
    on conflict (client_id, plateforme) do update
      set fait_le = coalesce(public.acces_plateformes.fait_le, excluded.fait_le);
end;
$$;

-- Le client a choisi son mot de passe : c'est sa première connexion, et son lien d'invitation ne sert plus.
create function public.espace_mot_de_passe_choisi()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.espaces
    set connecte_le = coalesce(connecte_le, now()), jeton = null, jeton_jusqua = null
    where user_id = (select auth.uid());
$$;

revoke execute on function public.espace_moi(), public.espace_acces_fait(text), public.espace_mot_de_passe_choisi() from public, anon;
grant execute on function public.espace_moi(), public.espace_acces_fait(text), public.espace_mot_de_passe_choisi() to authenticated;
