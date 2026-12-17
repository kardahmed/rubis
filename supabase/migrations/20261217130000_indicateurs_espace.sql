-- L'espace d'un client, section « Campagnes » (maquettes validées par Ahmad le 17/12/2026) :
-- un tableau en cadre avec des colonnes au choix et une ligne de total, comme dans un gestionnaire de publicités.
-- Trois niveaux : Rubis propose un préréglage, je coche par client les indicateurs qu'il a le droit de voir,
-- et le client range ses colonnes dans cette liste.

-- 1. Ce que je ne montre pas à un client. Vide : il a droit à tous les indicateurs (tout est coché au départ).
alter table public.clients add column if not exists indicateurs_caches text[] not null default '{}';

-- 2. Les colonnes que le client a choisies, gardées avec son accès. Préréglage vide : celui de l'objectif de ses campagnes.
alter table public.espaces add column if not exists colonnes_prereglage text not null default '';
alter table public.espaces add column if not exists colonnes text[] not null default '{}';

-- 3. Ses campagnes arrivent avec leurs mesures lues sur Meta (impressions, clics, vues, interactions…), sur toute leur durée.
-- Rien de plus que ce que mes indicateurs autorisés demandent : ce que je décoche ne sort pas de la base.
-- Toujours ni dollars, ni coût, ni compte pub. Le budget dit aussi le devis d'où vient sa facture, pour chercher et filtrer.
create or replace function public.espace_ads_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with moi as (
    select c.id, c.voit_adsets, c.indicateurs_caches
    from public.clients c
    where c.id = p_client
  ),
  -- Une mesure de Meta ne sort que si un indicateur que je montre à ce client en a besoin (liste : src/lib/colonnes-client.ts).
  permis as (
    select
      not (array['impressions', 'cpm', 'repetition', 'ctr', 'ctr_lien', 'accroche']::text[] <@ m.indicateurs_caches) as impressions,
      not (array['couverture', 'repetition']::text[] <@ m.indicateurs_caches) as couverture,
      not (array['ctr', 'clics']::text[] <@ m.indicateurs_caches) as clics,
      not (array['clics_lien', 'ctr_lien', 'cpc_lien']::text[] <@ m.indicateurs_caches) as clics_lien,
      not (array['vues_3s', 'accroche', 'tenue']::text[] <@ m.indicateurs_caches) as vues_3s,
      not (array['thruplays', 'cout_thruplay', 'tenue']::text[] <@ m.indicateurs_caches) as thruplays,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p25,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p50,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p75,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p95,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p100,
      not (array['reactions']::text[] <@ m.indicateurs_caches) as reactions,
      not (array['commentaires']::text[] <@ m.indicateurs_caches) as commentaires,
      not (array['partages']::text[] <@ m.indicateurs_caches) as partages,
      not (array['enregistrements']::text[] <@ m.indicateurs_caches) as enregistrements,
      not (array['conversations']::text[] <@ m.indicateurs_caches) as conversations,
      not (array['appels']::text[] <@ m.indicateurs_caches) as appels,
      not (array['appels_20s']::text[] <@ m.indicateurs_caches) as appels_20s,
      not (array['appels_60s', 'cout_appel_60s']::text[] <@ m.indicateurs_caches) as appels_60s
    from moi m
  ),
  mes_budgets as (
    select b.*,
      case
        when b.part_pct is not null and b.taux is not null and b.transaction_pct is not null and b.taux > 0
        then round(round(b.budget * b.part_pct / 100) / (round(b.taux * (100 + b.transaction_pct)) / 100), 2)
      end as dollars
    from public.budgets b join moi on moi.id = b.client_id
  ),
  mes_campagnes as (
    select k.*, b.budget as budget_vendu, b.dollars,
      public.campagne_resultat(k.id) as resultat,
      public.campagne_depense_usd(k.id) as depense_usd,
      public.campagne_sur_meta(k.id) as sur_meta
    from public.campagnes k join mes_budgets b on b.id = k.budget_id
  )
  select jsonb_build_object(
    'budgets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'genre', b.genre, 'numero', b.numero, 'facture_numero', f.numero, 'date', b.date, 'budget', b.budget,
        'etat', b.etat, 'commission_pct', case when b.etat in ('ouvert', 'termine') then b.commission_pct end,
        'cree_par_client', b.cree_par_client, 'refus_motif', b.refus_motif, 'repondu_le', b.repondu_le, 'termine_le', b.termine_le,
        'consomme', case when b.dollars > 0
          then least(b.budget, round(b.budget * coalesce((select sum(k.depense_usd) from mes_campagnes k where k.budget_id = b.id), 0) / b.dollars))
          else 0 end,
        'facturee', b.facture_fin_id is not null,
        'paye_le', (select max(p.date) from public.paiements p where p.facture_id = b.facture_id),
        'devis_numero', (select d.numero from public.devis d where d.id = f.devis_id)
      ) order by b.created_at desc)
      from mes_budgets b left join public.factures f on f.id = b.facture_id
    ), '[]'::jsonb),
    'demandes', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'texte', d.texte, 'etat', d.etat, 'date', (d.created_at at time zone 'Africa/Algiers')::date, 'traitee_le', d.traitee_le) order by d.created_at desc)
      from public.demandes d join moi on moi.id = d.client_id
    ), '[]'::jsonb),
    'campagnes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'budget_id', k.budget_id, 'ordre', k.ordre, 'nom', k.nom, 'plateforme', k.plateforme, 'objectif', k.objectif,
        'zone', k.zone, 'etat', k.etat, 'debut', k.debut, 'fin', k.fin,
        'budget_da', case when k.dollars > 0 then round(k.budget_vendu * k.budget_usd / k.dollars) else 0 end,
        'consomme_da', case when k.dollars > 0
          then least(round(k.budget_vendu * k.budget_usd / k.dollars), round(k.budget_vendu * k.depense_usd / k.dollars))
          else 0 end,
        'objectif_calcule', k.objectif_calcule, 'resultat', k.resultat,
        'mesures', case when k.sur_meta then (
          select jsonb_strip_nulls(jsonb_build_object(
            'impressions', case when p.impressions then coalesce(t.impressions, 0) end,
            'couverture', case when p.couverture then coalesce(t.couverture, 0) end,
            'clics', case when p.clics then coalesce(t.clics, 0) end,
            'clics_lien', case when p.clics_lien then coalesce(t.clics_lien, 0) end,
            'vues_3s', case when p.vues_3s then coalesce(t.vues_3s, 0) end,
            'thruplays', case when p.thruplays then coalesce(t.thruplays, 0) end,
            'p25', case when p.p25 then coalesce(t.p25, 0) end,
            'p50', case when p.p50 then coalesce(t.p50, 0) end,
            'p75', case when p.p75 then coalesce(t.p75, 0) end,
            'p95', case when p.p95 then coalesce(t.p95, 0) end,
            'p100', case when p.p100 then coalesce(t.p100, 0) end,
            'reactions', case when p.reactions then coalesce((t.actions ->> 'post_reaction')::numeric, 0) end,
            'commentaires', case when p.commentaires then coalesce((t.actions ->> 'comment')::numeric, 0) end,
            'partages', case when p.partages then coalesce((t.actions ->> 'post')::numeric, 0) end,
            'enregistrements', case when p.enregistrements then coalesce((t.actions ->> 'onsite_conversion.post_save')::numeric, 0) end,
            'conversations', case when p.conversations then coalesce((t.actions ->> 'onsite_conversion.messaging_conversation_started_7d')::numeric, 0) end,
            'appels', case when p.appels then greatest(coalesce((t.actions ->> 'click_to_call_native_call_placed')::numeric, 0), coalesce((t.actions ->> 'click_to_call_call_confirm')::numeric, 0)) end,
            'appels_20s', case when p.appels_20s then coalesce((t.actions ->> 'click_to_call_native_20s_call_connect')::numeric, 0) end,
            'appels_60s', case when p.appels_60s then coalesce((t.actions ->> 'click_to_call_native_60s_call_connect')::numeric, 0) end
          ))
          from public.meta_totaux t cross join permis p
          where t.user_id = k.user_id and t.niveau = 'campagne' and t.id = k.meta_campagne_id
        ) end,
        'adsets', case when (select voit_adsets from moi) = 'caches' then null else (
          select coalesce(jsonb_agg(jsonb_build_object(
            'ordre', a.ordre, 'ciblage', a.ciblage,
            'objectif_calcule', case when (select voit_adsets from moi) = 'resultats' then a.objectif_calcule end,
            'resultat', case when (select voit_adsets from moi) = 'resultats' then public.adset_resultat(a.id) end,
            'ads', (
              select coalesce(jsonb_agg(jsonb_build_object(
                'ordre', x.ordre, 'lien_type', x.lien_type, 'lien_url', x.lien_url, 'drive_url', x.drive_url, 'creatif', x.creatif,
                'resultat', case when (select voit_adsets from moi) = 'resultats' and not k.sur_meta then x.resultat end
              ) order by x.ordre), '[]'::jsonb)
              from public.ads x where x.adset_id = a.id
            )
          ) order by a.ordre), '[]'::jsonb)
          from public.adsets a where a.campagne_id = k.id
        ) end
      ) order by k.created_at, k.ordre)
      from mes_campagnes k
    ), '[]'::jsonb),
    'indicateurs_caches', coalesce((select to_jsonb(m.indicateurs_caches) from moi m), '[]'::jsonb)
  );
$$;
revoke execute on function public.espace_ads_de(uuid) from public, anon, authenticated;

-- 4. Le compte connecté retrouve ses colonnes avec ses informations.
create or replace function public.espace_moi()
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
    ), '[]'::jsonb),
    'colonnes', jsonb_build_object('prereglage', e.colonnes_prereglage, 'colonnes', to_jsonb(e.colonnes))
  )
  from public.espaces e
  join public.clients c on c.id = e.client_id
  where e.user_id = (select auth.uid());
$$;
revoke execute on function public.espace_moi() from public, anon;
grant execute on function public.espace_moi() to authenticated;

-- 5. Le client choisit ses colonnes : un préréglage, ou ses colonnes à lui (« libre »), dans l'ordre du tableau.
-- L'écran ne garde que les indicateurs connus et autorisés : ici, seule la forme est vérifiée.
create or replace function public.espace_choisir_colonnes(p_prereglage text, p_colonnes text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_prereglage is null or p_prereglage !~ '^[a-z_]{0,40}$' then
    raise exception 'Préréglage inconnu';
  end if;
  if coalesce(cardinality(p_colonnes), 0) > 40
    or exists (select 1 from unnest(coalesce(p_colonnes, '{}'::text[])) c(cle) where c.cle is null or c.cle !~ '^[a-z0-9_]{1,40}$') then
    raise exception 'Colonnes inconnues';
  end if;
  update public.espaces
    set colonnes_prereglage = p_prereglage, colonnes = coalesce(p_colonnes, '{}'::text[])
    where user_id = (select auth.uid());
  if not found then
    raise exception 'Votre espace est introuvable';
  end if;
end;
$$;
revoke execute on function public.espace_choisir_colonnes(text, text[]) from public, anon;
grant execute on function public.espace_choisir_colonnes(text, text[]) to authenticated;

-- 6. Un client ajouté par une agence prend ses réglages : désormais aussi les indicateurs que je montre à cette agence.
create or replace function public.espace_agence_ajouter_client(p_nom text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agence record;
  v_id uuid;
begin
  select a.id, a.user_id, a.budget_ads, a.gestion, a.gestion_pct, a.voit_adsets, a.plateformes, a.indicateurs_caches into v_agence
    from public.espaces e join public.clients a on a.id = e.client_id
    where e.user_id = (select auth.uid()) and a.type = 'agence';
  if not found then
    raise exception 'Votre espace n’ajoute pas de client';
  end if;
  if coalesce(btrim(p_nom), '') = '' then
    raise exception 'Indiquez le nom du client';
  end if;
  if (select count(*) from public.clients c where c.agence_id = v_agence.id) >= 300 then
    raise exception 'Vous avez déjà beaucoup de clients : écrivez à votre agence';
  end if;
  insert into public.clients (user_id, type, nom, agence_id, ajoute_par_agence, budget_ads, gestion, gestion_pct, voit_adsets, plateformes, indicateurs_caches)
    values (v_agence.user_id, 'pro', left(regexp_replace(btrim(p_nom), '\s+', ' ', 'g'), 160), v_agence.id, true,
      v_agence.budget_ads, v_agence.gestion, v_agence.gestion_pct, v_agence.voit_adsets, v_agence.plateformes, v_agence.indicateurs_caches)
    returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.espace_agence_ajouter_client(text) from public, anon;
grant execute on function public.espace_agence_ajouter_client(text) to authenticated;
