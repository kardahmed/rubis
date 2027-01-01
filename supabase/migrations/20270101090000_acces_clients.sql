-- Accès des clients (maquette validée le 01/01/2027) : un lien guide le client sur son téléphone pour partager ses comptes
-- (page, Instagram, compte pub, pixel, TikTok, Google Ads), et Rubis vérifie ce qui est arrivé. Trois tables neuves ; rien
-- de ce qui existe n'est modifié. « acces_plateformes » (le reçu par plateforme) continue d'être tenu à jour par Rubis.
begin;

-- Un lien par client : ce qui est demandé, où il en est, ce qui le bloque.
create table if not exists public.acces_liens (
  client_id uuid primary key references public.clients (id) on delete cascade,
  jeton text not null unique check (jeton ~ '^[A-Za-z0-9_-]{20,64}$'),
  message text not null default '' check (char_length(message) <= 1500),
  etape text not null default 'accueil' check (etape ~ '^[a-z_]{1,40}$'),
  bm text not null default '' check (bm in ('', 'oui', 'non')),
  -- Ce que le client a collé (lien de sa page, numéros de comptes) et ce que Rubis en a trouvé.
  infos jsonb not null default '{}'::jsonb check (jsonb_typeof(infos) = 'object'),
  -- Demandes parties chez Meta depuis ce lien : un plafond évite tout abus d'un lien qui circule.
  demandes integer not null default 0,
  blocage text not null default '' check (blocage in ('', 'demande', 'admin', 'erreur', 'appel')),
  blocage_detail text not null default '' check (char_length(blocage_detail) <= 500),
  -- La capture d'écran qu'il a envoyée : son chemin dans le casier privé des justificatifs.
  capture text not null default '' check (char_length(capture) <= 200),
  appel_le timestamptz,
  cree_le timestamptz not null default now(),
  envoye_le timestamptz,
  relance_le timestamptz,
  ouvert_le timestamptz,
  vu_le timestamptz,
  verifie_le timestamptz
);

-- Chaque accès demandé, un par un.
create table if not exists public.acces_elements (
  client_id uuid not null references public.clients (id) on delete cascade,
  plateforme text not null check (char_length(plateforme) between 1 and 40),
  element text not null check (element in ('page', 'instagram', 'compte', 'pixel', 'chaine')),
  compte text not null default '' check (char_length(compte) <= 120),
  nom text not null default '' check (char_length(nom) <= 200),
  demande_le date,
  fait_le date,
  recu_le date,
  -- Le client n'en a pas (pas de pixel, par exemple).
  sans boolean not null default false,
  -- Reçu constaté par Rubis lui-même, et non confirmé à la main.
  auto boolean not null default false,
  primary key (client_id, plateforme, element)
);

-- Son parcours : ce qu'il a fait, dans l'ordre.
create table if not exists public.acces_journal (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.clients (id) on delete cascade,
  le timestamptz not null default now(),
  texte text not null check (char_length(texte) between 1 and 300)
);
create index if not exists acces_journal_client on public.acces_journal (client_id, le desc);

-- Moi seul, pour mes clients ; aucun compte client ni visiteur n'entre. Le lien du client passe par le serveur.
do $regles$
declare t text;
begin
  foreach t in array array['acces_liens', 'acces_elements', 'acces_journal'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "gerant" on public.%I', t);
    execute format('create policy "gerant" on public.%I for all to authenticated
      using (not (select public.est_client()) and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
      with check (not (select public.est_client()) and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated, service_role', t);
  end loop;
end
$regles$;

commit;
