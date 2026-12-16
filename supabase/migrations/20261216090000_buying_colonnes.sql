-- Media buying, « Colonnes » (ligne 2, maquettes validées le 15/12/2026) : le préréglage choisi reste en place à la prochaine visite,
-- mes préréglages à moi, et mes indicateurs (une formule entre des indicateurs).

-- Mes préréglages : un nom, et les colonnes dans l'ordre du tableau.
create table if not exists public.buying_prereglages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 60),
  colonnes jsonb not null default '[]' check (jsonb_typeof(colonnes) = 'array'),
  cree_le timestamptz not null default now(),
  unique (user_id, nom)
);

-- Mes indicateurs : « Couverture ÷ Appels ». La formule est une suite d'indicateurs et de signes.
create table if not exists public.buying_indicateurs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 60),
  formule jsonb not null check (jsonb_typeof(formule) = 'array'),
  format text not null default 'nombre' check (format in ('nombre', 'pourcentage', 'dollars')),
  description text not null default '' check (char_length(description) <= 200),
  cree_le timestamptz not null default now(),
  unique (user_id, nom)
);

-- Ce qui est affiché en ce moment : un préréglage de Rubis (« performance »…), un des miens (« p:<id> »), ou des colonnes choisies à la main (« libre »).
create table if not exists public.buying_reglages (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  prereglage text not null default 'performance' check (char_length(prereglage) <= 60),
  colonnes jsonb not null default '[]' check (jsonb_typeof(colonnes) = 'array'),
  modifie_le timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['buying_prereglages', 'buying_indicateurs', 'buying_reglages'] loop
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

-- Les sommes des colonnes Vidéo et Interactions, par campagne, par ad set ou par pub, sur une période (ou depuis le début).
-- Elles se font dans la base : les actions de chaque jour sont trop lourdes pour passer une à une par le serveur.
create or replace function public.meta_sommes(p_niveau text, p_depuis date, p_jusqua date, p_campagnes text[])
returns table (
  id text,
  lectures bigint,
  vues_3s bigint,
  thruplays bigint,
  p25 bigint,
  p50 bigint,
  p75 bigint,
  p95 bigint,
  p100 bigint,
  reactions numeric,
  commentaires numeric,
  partages numeric,
  enregistrements numeric,
  conversations numeric,
  appels numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    case p_niveau when 'campagne' then j.campagne_id when 'adset' then j.adset_id else j.ad_id end as id,
    sum(j.lectures)::bigint,
    sum(j.vues_3s)::bigint,
    sum(j.thruplays)::bigint,
    sum(j.p25)::bigint,
    sum(j.p50)::bigint,
    sum(j.p75)::bigint,
    sum(j.p95)::bigint,
    sum(j.p100)::bigint,
    coalesce(sum((j.actions ->> 'post_reaction')::numeric), 0),
    coalesce(sum((j.actions ->> 'comment')::numeric), 0),
    coalesce(sum((j.actions ->> 'post')::numeric), 0),
    coalesce(sum((j.actions ->> 'onsite_conversion.post_save')::numeric), 0),
    coalesce(sum((j.actions ->> 'onsite_conversion.messaging_conversation_started_7d')::numeric), 0),
    -- Un appel se compte de deux façons chez Meta selon la campagne : la plus grande des deux, jamais leur somme.
    greatest(coalesce(sum((j.actions ->> 'click_to_call_native_call_placed')::numeric), 0), coalesce(sum((j.actions ->> 'click_to_call_call_confirm')::numeric), 0))
  from public.meta_jours j
  where j.user_id = (select auth.uid())
    and j.campagne_id = any (p_campagnes)
    and (p_depuis is null or j.jour >= p_depuis)
    and j.jour <= p_jusqua
  group by 1
  order by 1
$$;
revoke all on function public.meta_sommes(text, date, date, text[]) from public, anon;
grant execute on function public.meta_sommes(text, date, date, text[]) to authenticated, service_role;
