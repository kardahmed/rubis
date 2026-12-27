-- Rapport : l'analyse et les recommandations (maquette validée par Ahmad le 27/12/2026). Nigrou écrit le brouillon à partir
-- des chiffres du rapport ; Ahmad le corrige et le valide dans l'onglet « Rapport » de la fiche ; le client ne voit que le
-- texte validé, dans le PDF et le lien de son rapport.

-- Une analyse : le client, la période du rapport (en dates ; « du » vide : depuis le début), le dossier lu ce jour-là,
-- le brouillon de Nigrou, et le texte validé. Le brouillon reste tel que Nigrou l'a écrit ; seul « texte » sort chez le client.
create table if not exists public.rapport_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  du date,
  au date not null,
  etat text not null default 'attente' check (etat in ('attente', 'faite', 'erreur')),
  erreur text not null default '' check (char_length(erreur) <= 500),
  dossier jsonb not null default '{}',
  brouillon jsonb not null default '{}',
  texte jsonb,
  valide_le timestamptz,
  modele text not null default '',
  jetons_entree integer not null default 0,
  jetons_sortie integer not null default 0,
  cout_usd numeric(10, 4),
  cree_le timestamptz not null default now(),
  finie_le timestamptz,
  check (du is null or du <= au),
  check ((texte is null) = (valide_le is null))
);
create index if not exists rapport_analyses_client on public.rapport_analyses (user_id, client_id, au desc, cree_le desc);
alter table public.rapport_analyses enable row level security;
drop policy if exists "proprietaire" on public.rapport_analyses;
create policy "proprietaire" on public.rapport_analyses for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid()))
  );
drop policy if exists "sauf_clients" on public.rapport_analyses;
create policy "sauf_clients" on public.rapport_analyses as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.rapport_analyses from anon, authenticated;
grant select, insert, update, delete on table public.rapport_analyses to authenticated;
grant all on table public.rapport_analyses to service_role;

-- Le détail Meta des campagnes d'un rapport, pour le dossier de Nigrou : par campagne, dans la monnaie de son compte (Rubis
-- le ramène au coût du client, en dinars, avec le consommé et la commission de chaque campagne). Les pubs (avec l'accroche
-- et la tenue de leurs vidéos), les mois, les heures, l'âge et le genre, les emplacements et les wilayas en clics. « resultats »
-- d'une répartition : ceux du résultat de sa campagne.
create or replace function public.rapport_dossier_meta(p_campagnes text[])
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with camp as (
    select c.user_id, c.id, m.devise, coalesce(t.resultat_type, '') as type, coalesce(t.resultats, 0) as resultats, coalesce(t.couverture, 0) as couverture
    from public.meta_campagnes c
    join public.meta_comptes m on m.user_id = c.user_id and m.id = c.compte_id
    left join public.meta_totaux t on t.user_id = c.user_id and t.niveau = 'campagne' and t.id = c.id
    where c.user_id = (select auth.uid()) and c.id = any (p_campagnes)
  ),
  j as (
    select j.user_id, j.campagne_id, j.ad_id, j.jour, j.depense, j.impressions, j.clics_lien, j.vues_3s, j.thruplays,
      greatest(coalesce((j.actions ->> 'click_to_call_native_call_placed')::numeric, 0), coalesce((j.actions ->> 'click_to_call_call_confirm')::numeric, 0)) as appels,
      coalesce((j.actions ->> 'click_to_call_native_20s_call_connect')::numeric, 0) as a20,
      coalesce((j.actions ->> 'click_to_call_native_60s_call_connect')::numeric, 0) as a60,
      coalesce((j.actions ->> 'onsite_conversion.messaging_conversation_started_7d')::numeric, 0) as conversations,
      coalesce((j.actions ->> 'lead')::numeric, 0) as prospects
    from camp c
    join public.meta_jours j on j.user_id = c.user_id and j.campagne_id = c.id
  )
  select jsonb_build_object(
    'campagnes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'devise', c.devise, 'resultat_type', c.type, 'resultats', c.resultats, 'couverture', c.couverture,
        'depense', coalesce(x.depense, 0), 'du', x.du, 'au', x.au, 'impressions', coalesce(x.impressions, 0), 'clics_lien', coalesce(x.clics_lien, 0),
        'vues_3s', coalesce(x.vues_3s, 0), 'thruplays', coalesce(x.thruplays, 0),
        'appels', coalesce(x.appels, 0), 'appels_20s', coalesce(x.a20, 0), 'appels_60s', coalesce(x.a60, 0)
      ) order by c.id)
      from camp c
      left join lateral (
        select sum(j.depense) as depense, min(j.jour) filter (where j.depense > 0) as du, max(j.jour) filter (where j.depense > 0) as au,
          sum(j.impressions) as impressions, sum(j.clics_lien) as clics_lien, sum(j.vues_3s) as vues_3s, sum(j.thruplays) as thruplays,
          sum(j.appels) as appels, sum(j.a20) as a20, sum(j.a60) as a60
        from j where j.campagne_id = c.id
      ) x on true), '[]'::jsonb),
    'pubs', coalesce((
      select jsonb_agg(z.o order by z.d desc)
      from (
        select sum(j.depense) as d, jsonb_build_object(
          'campagne', min(j.campagne_id), 'nom', coalesce(min(a.nom), ''), 'genre', coalesce(min(a.genre), ''),
          'largeur', coalesce(min(a.largeur), 0), 'hauteur', coalesce(min(a.hauteur), 0),
          'du', min(j.jour) filter (where j.depense > 0), 'au', max(j.jour) filter (where j.depense > 0),
          'depense', sum(j.depense), 'impressions', sum(j.impressions), 'couverture', coalesce(min(t.couverture), 0),
          'vues_3s', sum(j.vues_3s), 'thruplays', sum(j.thruplays), 'clics_lien', sum(j.clics_lien),
          'appels', sum(j.appels), 'appels_20s', sum(j.a20), 'appels_60s', sum(j.a60), 'conversations', sum(j.conversations), 'prospects', sum(j.prospects),
          'resultat_type', coalesce(min(t.resultat_type), ''), 'resultats', coalesce(min(t.resultats), 0)
        ) as o
        from j
        left join public.meta_ads a on a.user_id = j.user_id and a.id = j.ad_id
        left join public.meta_totaux t on t.user_id = j.user_id and t.niveau = 'ad' and t.id = j.ad_id
        group by j.ad_id
        having sum(j.depense) > 0
        order by sum(j.depense) desc
        limit 40
      ) z), '[]'::jsonb),
    'mois', coalesce((
      select jsonb_agg(jsonb_build_object(
        'campagne', x.campagne_id, 'mois', x.mois, 'depense', x.depense, 'impressions', x.impressions, 'thruplays', x.thruplays, 'clics_lien', x.clics_lien,
        'appels', x.appels, 'appels_20s', x.a20, 'appels_60s', x.a60, 'conversations', x.conversations, 'prospects', x.prospects
      ) order by x.mois, x.campagne_id)
      from (
        select j.campagne_id, to_char(j.jour, 'YYYY-MM') as mois, sum(j.depense) as depense, sum(j.impressions) as impressions, sum(j.thruplays) as thruplays,
          sum(j.clics_lien) as clics_lien, sum(j.appels) as appels, sum(j.a20) as a20, sum(j.a60) as a60, sum(j.conversations) as conversations, sum(j.prospects) as prospects
        from j group by 1, 2 having sum(j.depense) > 0
      ) x), '[]'::jsonb),
    'heures', coalesce((
      select jsonb_agg(jsonb_build_object('campagne', x.id, 'heure', x.heure, 'depense', x.depense, 'resultats', x.n) order by x.id, x.heure)
      from (
        select c.id, h.heure, sum(h.depense) as depense, sum(case when h.resultat_type = c.type then coalesce(h.resultats, 0) else 0 end) as n
        from camp c join public.meta_heures h on h.user_id = c.user_id and h.campagne_id = c.id
        group by 1, 2
      ) x), '[]'::jsonb),
    'age_genre', coalesce((
      select jsonb_agg(jsonb_build_object('campagne', x.id, 'cle', x.cle, 'depense', x.depense, 'impressions', x.impressions, 'resultats', x.n) order by x.id, x.cle)
      from (
        select c.id, r.cle, sum(r.depense) as depense, sum(r.impressions) as impressions, sum(case when r.resultat_type = c.type then coalesce(r.resultats, 0) else 0 end) as n
        from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
        where r.genre = 'age_genre'
        group by 1, 2
      ) x), '[]'::jsonb),
    'emplacements', coalesce((
      select jsonb_agg(jsonb_build_object('campagne', x.id, 'cle', x.cle, 'depense', x.depense, 'impressions', x.impressions, 'resultats', x.n) order by x.id, x.cle)
      from (
        select c.id, r.cle, sum(r.depense) as depense, sum(r.impressions) as impressions, sum(case when r.resultat_type = c.type then coalesce(r.resultats, 0) else 0 end) as n
        from camp c join public.meta_repartitions_ads r on r.user_id = c.user_id and r.campagne_id = c.id
        where r.genre = 'emplacement'
        group by 1, 2
      ) x), '[]'::jsonb),
    'wilayas', coalesce((
      select jsonb_agg(jsonb_build_object('campagne', x.id, 'cle', x.cle, 'clics', x.clics, 'impressions', x.impressions) order by x.id, x.clics desc, x.cle)
      from (
        select c.id, r.cle, sum(r.clics) as clics, sum(r.impressions) as impressions,
          row_number() over (partition by c.id order by sum(r.clics) desc, r.cle) as rang
        from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
        where r.genre = 'region'
        group by c.id, r.cle
      ) x
      where x.rang <= 8 and x.clics > 0), '[]'::jsonb)
  );
$$;
revoke all on function public.rapport_dossier_meta(text[]) from public, anon;
grant execute on function public.rapport_dossier_meta(text[]) to authenticated, service_role;

-- L'analyse validée que montre le lien d'un rapport, sans compte : rien sans la bonne empreinte. La plus récente qui part
-- du même jour que le lien et ne va pas plus loin que lui. Seul le texte validé sort, jamais le brouillon ni le dossier.
create or replace function public.rapport_public_analyse(p_empreinte text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('du', a.du, 'au', a.au, 'valide_le', a.valide_le, 'texte', a.texte)
  from public.rapports_liens l
  join public.rapport_analyses a on a.client_id = l.client_id and a.user_id = l.user_id
  where l.empreinte = p_empreinte
    and a.texte is not null
    and a.du is not distinct from l.du
    and a.au <= l.au
  order by a.au desc, a.valide_le desc
  limit 1;
$$;
revoke all on function public.rapport_public_analyse(text) from public;
grant execute on function public.rapport_public_analyse(text) to anon, authenticated;
