-- Nigrou analyste (maquette validée par Ahmad le 16/12/2026) : les analyses, et le dossier de chiffres que Nigrou lit.
-- Nigrou n'invente aucun chiffre : la base calcule le dossier, l'IA écrit ce qu'elle y lit, et Rubis revérifie chaque nombre.

-- Le retour visé d'un client : à partir de combien de DA de chiffre d'affaires pour 1 DA de pub il gagne de l'argent.
-- Sans lui, Nigrou ne dit jamais « rentable ».
alter table public.clients add column if not exists retour_vise numeric(10, 2) check (retour_vise is null or retour_vise > 0);

-- Une analyse : son périmètre (des campagnes de Meta, sous un titre), le dossier lu ce jour-là, et ce que Nigrou en a écrit.
-- « cle » : « b:<budget> » pour un bon de commande ou une avance, « l:<client ou ->:<numéro ou -> » pour un lot pas encore attribué.
create table if not exists public.nigrou_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cle text not null check (char_length(cle) between 3 and 160),
  client_id uuid references public.clients (id) on delete set null,
  budget_id uuid references public.budgets (id) on delete set null,
  titre text not null default '' check (char_length(titre) <= 200),
  sous text not null default '' check (char_length(sous) <= 300),
  campagnes text[] not null default '{}',
  etat text not null default 'attente' check (etat in ('attente', 'faite', 'erreur')),
  dossier jsonb not null default '{}',
  resultat jsonb not null default '{}',
  modele text not null default '',
  jetons_entree integer not null default 0,
  jetons_sortie integer not null default 0,
  cout_usd numeric(10, 4),
  erreur text not null default '',
  cree_le timestamptz not null default now(),
  finie_le timestamptz
);
create index if not exists nigrou_analyses_cle on public.nigrou_analyses (user_id, cle, cree_le desc);
alter table public.nigrou_analyses enable row level security;
drop policy if exists "proprietaire" on public.nigrou_analyses;
create policy "proprietaire" on public.nigrou_analyses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.nigrou_analyses;
create policy "sauf_clients" on public.nigrou_analyses as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.nigrou_analyses from anon, authenticated;
grant select, insert, update, delete on table public.nigrou_analyses to authenticated;
grant all on table public.nigrou_analyses to service_role;

-- Le dossier : tout ce que Rubis sait de ces campagnes, en dollars au taux de chaque jour (mes taux d'abord, sinon le marché).
-- Campagnes, ensembles (avec leur budget et leur jour le plus cher), pubs (avec leur part de la dépense de l'ensemble),
-- mois par mois, appels lancés / de 20 secondes / d'une minute, qui répond (âge et genre, heures, plateformes, wilayas en clics).
create or replace function public.nigrou_dossier(p_campagnes text[])
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with camp as (
    select c.user_id, c.id, c.compte_id, c.nom, c.objectif, c.etat, m.devise
    from public.meta_campagnes c
    join public.meta_comptes m on m.user_id = c.user_id and m.id = c.compte_id
    where c.user_id = (select auth.uid()) and c.id = any (p_campagnes)
  ),
  j as (
    select j.campagne_id, j.adset_id, j.ad_id, j.jour, j.impressions, j.clics,
      case when m.devise = 'USD' then j.depense else j.depense * coalesce(p.valeur_dollar, t.valeur_dollar, 0) end as dollars,
      greatest(coalesce((j.actions ->> 'click_to_call_native_call_placed')::numeric, 0), coalesce((j.actions ->> 'click_to_call_call_confirm')::numeric, 0)) as appels,
      coalesce((j.actions ->> 'click_to_call_native_20s_call_connect')::numeric, 0) as a20,
      coalesce((j.actions ->> 'click_to_call_native_60s_call_connect')::numeric, 0) as a60,
      coalesce((j.actions ->> 'click_to_call_callback_request_submitted')::numeric, 0) as rappels,
      coalesce((j.actions ->> 'lead')::numeric, 0) as prospects,
      coalesce((j.actions ->> 'onsite_conversion.messaging_conversation_started_7d')::numeric, 0) as conversations
    from camp m
    join public.meta_jours j on j.user_id = m.user_id and j.campagne_id = m.id
    left join lateral (select y.valeur_dollar from public.meta_taux_periodes y where y.user_id = j.user_id and y.devise = m.devise and y.depuis <= j.jour order by y.depuis desc limit 1) p on true
    left join lateral (select x.valeur_dollar from public.meta_taux x where x.devise = m.devise and x.jour <= j.jour order by x.jour desc limit 1) t on true
  ),
  -- Ce que les campagnes comptent. « Répondre », c'est d'abord appeler, écrire, laisser ses coordonnées, acheter (rang 1) ;
  -- puis visiter (rang 2) ; puis réagir ou regarder (rang 3). Être touché par la pub n'est pas une réponse.
  types as (
    select t.resultat_type, sum(coalesce(t.resultats, 0)) as n,
      case
        when t.resultat_type ~ '(click_to_call|messaging|lead|purchase|registration|custom|app_install|add_to_cart|checkout|payment_info)' then 1
        when t.resultat_type ~ '(link_click|landing_page_view|profile_visit|view_content|search)' then 2
        else 3
      end as rang
    from camp c join public.meta_totaux t on t.user_id = c.user_id and t.niveau = 'campagne' and t.id = c.id
    where coalesce(t.resultats, 0) > 0 and t.resultat_type not in ('', 'reach', 'impressions', 'mixed')
    group by t.resultat_type
  ),
  quoi as (select resultat_type from types order by rang, n desc, resultat_type limit 1),
  par_campagne as (
    select j.campagne_id, round(sum(j.dollars), 2) as depense, count(distinct j.jour) filter (where j.dollars > 0) as jours,
      min(j.jour) filter (where j.dollars > 0) as du, max(j.jour) filter (where j.dollars > 0) as au,
      sum(j.impressions) as impressions, sum(j.clics) as clics, sum(j.appels) as appels, sum(j.a20) as a20, sum(j.a60) as a60
    from j group by j.campagne_id
  ),
  jours_ens as (select j.adset_id, j.jour, sum(j.dollars) as dollars from j group by j.adset_id, j.jour),
  par_ensemble as (
    select j.adset_id, min(j.campagne_id) as campagne_id, round(sum(j.dollars), 2) as depense, count(distinct j.jour) filter (where j.dollars > 0) as jours,
      min(j.jour) filter (where j.dollars > 0) as du, max(j.jour) filter (where j.dollars > 0) as au,
      sum(j.appels) as appels, sum(j.a20) as a20, sum(j.a60) as a60, sum(j.rappels) as rappels, sum(j.prospects) as prospects, sum(j.conversations) as conversations,
      count(distinct j.ad_id) filter (where j.dollars > 0) as pubs
    from j group by j.adset_id
  ),
  par_pub as (
    select j.ad_id, min(j.adset_id) as adset_id, min(j.campagne_id) as campagne_id, round(sum(j.dollars), 2) as depense, count(distinct j.jour) filter (where j.dollars > 0) as jours,
      min(j.jour) filter (where j.dollars > 0) as du, max(j.jour) filter (where j.dollars > 0) as au, sum(j.impressions) as impressions, sum(j.clics) as clics,
      sum(j.appels) as appels, sum(j.a20) as a20, sum(j.a60) as a60, sum(j.rappels) as rappels, sum(j.prospects) as prospects, sum(j.conversations) as conversations
    from j group by j.ad_id
  )
  select jsonb_build_object(
    'lu_le', current_date,
    'campagnes_lues', (select count(*) from camp),
    'periode', (select jsonb_build_object('du', min(j.jour) filter (where j.dollars > 0), 'au', max(j.jour) filter (where j.dollars > 0)) from j),
    'resultat_type', coalesce((select resultat_type from quoi), ''),
    'total', (select jsonb_build_object(
        'depense', coalesce(round(sum(j.dollars), 2), 0),
        'appels', coalesce(sum(j.appels), 0), 'appels_20s', coalesce(sum(j.a20), 0), 'appels_60s', coalesce(sum(j.a60), 0),
        'rappels', coalesce(sum(j.rappels), 0), 'prospects', coalesce(sum(j.prospects), 0), 'conversations', coalesce(sum(j.conversations), 0),
        'resultats', coalesce((select sum(t.resultats) from camp c join public.meta_totaux t on t.user_id = c.user_id and t.niveau = 'campagne' and t.id = c.id where t.resultat_type = (select resultat_type from quoi)), 0),
        'depense_des_campagnes_a_resultat', coalesce((select round(sum(pc.depense), 2) from par_campagne pc join public.meta_totaux t on t.user_id = (select auth.uid()) and t.niveau = 'campagne' and t.id = pc.campagne_id where t.resultat_type = (select resultat_type from quoi)), 0)
      ) from j),
    'campagnes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nom', c.nom, 'objectif', c.objectif, 'etat', c.etat, 'du', pc.du, 'au', pc.au, 'jours', coalesce(pc.jours, 0), 'depense', coalesce(pc.depense, 0),
        'resultat_type', coalesce(t.resultat_type, ''), 'resultats', coalesce(t.resultats, 0), 'couverture', coalesce(t.couverture, 0),
        'impressions', coalesce(pc.impressions, 0), 'clics', coalesce(pc.clics, 0), 'appels', coalesce(pc.appels, 0), 'appels_20s', coalesce(pc.a20, 0), 'appels_60s', coalesce(pc.a60, 0),
        'cout_par_resultat', round(pc.depense / nullif(t.resultats, 0), 2), 'cout_par_appel_60s', round(pc.depense / nullif(pc.a60, 0), 2)
      ) order by pc.du nulls last, c.nom)
      from camp c
      left join par_campagne pc on pc.campagne_id = c.id
      left join public.meta_totaux t on t.user_id = c.user_id and t.niveau = 'campagne' and t.id = c.id), '[]'::jsonb),
    'ensembles', coalesce((
      select jsonb_agg(x.o order by x.du nulls last, x.nom) from (
        select pe.du, s.nom, jsonb_build_object(
          'nom', s.nom, 'campagne', c.nom, 'but', s.but,
          'budget_par_jour', case when coalesce(s.budget_jour, 0) > 0 then round(s.budget_jour / 100.0 * tx.dollar, 2) end,
          'budget_total', case when coalesce(s.budget_total, 0) > 0 then round(s.budget_total / 100.0 * tx.dollar, 2) end,
          'du', pe.du, 'au', pe.au, 'jours', pe.jours, 'pubs', pe.pubs, 'depense', pe.depense,
          'depense_par_jour', case when pe.jours > 0 then round(pe.depense / pe.jours, 2) end,
          'jour_le_plus_cher', (select jsonb_build_object('jour', je.jour, 'depense', round(je.dollars, 2)) from jours_ens je where je.adset_id = pe.adset_id order by je.dollars desc, je.jour limit 1),
          'appels', pe.appels, 'appels_20s', pe.a20, 'appels_60s', pe.a60, 'rappels', pe.rappels, 'prospects', pe.prospects, 'conversations', pe.conversations,
          'cout_par_appel', round(pe.depense / nullif(pe.appels, 0), 2), 'cout_par_appel_60s', round(pe.depense / nullif(pe.a60, 0), 2)
        ) as o
        from par_ensemble pe
        join camp c on c.id = pe.campagne_id
        -- Le budget de l'ensemble, en dollars au taux de son premier jour.
        left join lateral (
          select case when c.devise = 'USD' then 1 else coalesce(
            (select y.valeur_dollar from public.meta_taux_periodes y where y.user_id = c.user_id and y.devise = c.devise and y.depuis <= coalesce(pe.du, current_date) order by y.depuis desc limit 1),
            (select x.valeur_dollar from public.meta_taux x where x.devise = c.devise and x.jour <= coalesce(pe.du, current_date) order by x.jour desc limit 1), 0) end as dollar
        ) tx on true
        left join public.meta_adsets s on s.user_id = c.user_id and s.id = pe.adset_id
        where pe.depense > 0
        order by pe.depense desc
        limit 40
      ) x), '[]'::jsonb),
    'pubs', coalesce((
      select jsonb_agg(x.o order by x.depense desc, x.nom) from (
        select pp.depense, a.nom, jsonb_build_object(
          'nom', a.nom, 'campagne', c.nom, 'ensemble', s.nom, 'genre', coalesce(a.genre, ''),
          'format', case when coalesce(a.largeur, 0) > 0 and coalesce(a.hauteur, 0) > 0 then a.largeur || 'x' || a.hauteur else '' end,
          'du', pp.du, 'au', pp.au, 'jours', pp.jours, 'depense', pp.depense,
          'part_de_son_ensemble_pct', case when pe.depense > 0 then round(pp.depense / pe.depense * 100) end,
          'impressions', pp.impressions, 'clics', pp.clics,
          'appels', pp.appels, 'appels_20s', pp.a20, 'appels_60s', pp.a60, 'rappels', pp.rappels, 'prospects', pp.prospects, 'conversations', pp.conversations,
          'resultat_type', coalesce(t.resultat_type, ''), 'resultats', coalesce(t.resultats, 0),
          'cout_par_resultat', round(pp.depense / nullif(t.resultats, 0), 2), 'cout_par_appel', round(pp.depense / nullif(pp.appels, 0), 2), 'cout_par_appel_60s', round(pp.depense / nullif(pp.a60, 0), 2)
        ) as o
        from par_pub pp
        join camp c on c.id = pp.campagne_id
        join par_ensemble pe on pe.adset_id = pp.adset_id
        left join public.meta_ads a on a.user_id = c.user_id and a.id = pp.ad_id
        left join public.meta_adsets s on s.user_id = c.user_id and s.id = pp.adset_id
        left join public.meta_totaux t on t.user_id = c.user_id and t.niveau = 'ad' and t.id = pp.ad_id
        where pp.depense > 0
        order by pp.depense desc
        limit 60
      ) x), '[]'::jsonb),
    'mois', coalesce((
      select jsonb_agg(jsonb_build_object('mois', x.mois, 'depense', x.depense, 'appels', x.appels, 'appels_20s', x.a20, 'appels_60s', x.a60, 'prospects', x.prospects, 'conversations', x.conversations) order by x.mois)
      from (select to_char(j.jour, 'YYYY-MM') as mois, round(sum(j.dollars), 2) as depense, sum(j.appels) as appels, sum(j.a20) as a20, sum(j.a60) as a60, sum(j.prospects) as prospects, sum(j.conversations) as conversations from j group by 1 having sum(j.dollars) > 0) x), '[]'::jsonb),
    'age_genre', coalesce((
      select jsonb_agg(jsonb_build_array(x.cle, round(x.n)) order by x.n desc, x.cle)
      from (select r.cle, sum(r.resultats) as n from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
            where r.genre = 'age_genre' and coalesce(r.resultats, 0) > 0 and r.resultat_type = (select resultat_type from quoi) group by r.cle order by 2 desc limit 14) x), '[]'::jsonb),
    'heures', coalesce((
      select jsonb_agg(jsonb_build_array(x.heure, round(x.n)) order by x.heure)
      from (select h.heure, sum(h.resultats) as n from camp c join public.meta_heures h on h.user_id = c.user_id and h.campagne_id = c.id
            where coalesce(h.resultats, 0) > 0 and h.resultat_type = (select resultat_type from quoi) group by h.heure) x), '[]'::jsonb),
    'wilayas_en_clics', coalesce((
      select jsonb_agg(jsonb_build_array(x.cle, x.n) order by x.n desc, x.cle)
      from (select r.cle, sum(r.clics) as n from camp c join public.meta_repartitions r on r.user_id = c.user_id and r.campagne_id = c.id
            where r.genre = 'region' and r.clics > 0 and r.resultat_type = (select resultat_type from quoi) group by r.cle order by 2 desc limit 8) x), '[]'::jsonb),
    'plateformes', coalesce((
      select jsonb_agg(jsonb_build_array(x.nom, round(x.n), x.vues) order by x.n desc, x.vues desc, x.nom)
      from (select split_part(r.cle, '|', 1) as nom, sum(case when r.resultat_type = (select resultat_type from quoi) then coalesce(r.resultats, 0) else 0 end) as n, sum(r.impressions) as vues
            from camp c
            join public.meta_ads a on a.user_id = c.user_id and a.campagne_id = c.id
            join public.meta_repartitions_ads r on r.user_id = a.user_id and r.ad_id = a.id and r.genre = 'emplacement'
            group by 1) x), '[]'::jsonb)
  );
$$;
revoke all on function public.nigrou_dossier(text[]) from public, anon;
grant execute on function public.nigrou_dossier(text[]) to authenticated, service_role;
