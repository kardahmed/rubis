-- L'espace client d'un groupe (maquette validée le 21/12/2026, pour tous les clients) :
-- 1. un seul espace par groupe de sociétés : le compte voit toutes les sociétés de son groupe, chaque document reste au nom
--    de sa société (le compte peut être ouvert depuis la fiche de n'importe quelle société du groupe) ;
-- 2. les abonnements en DA ; 4. les notifications pour tous les clients (livrable publié, facture émise, paiement reçu,
--    abonnement à renouveler, résultats mis à jour), lues par le compte une à une ou toutes ensemble ;
-- 8. chaque document porte sa société, pour le filtre par société.
-- Le rapport d'une fiche et l'espace d'une agence lisent les Ads d'une seule société, comme avant (espace_ads_societe).
begin;

-- Les sociétés d'un espace : le client, et les autres sociétés de son groupe (mêmes propriétaire et groupe).
-- Un client d'agence ne voit pas Rubis : il n'entre dans aucun groupe d'espace.
create or replace function public.societes_du_groupe(p_client uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.clients c where c.id = p_client
  union
  select o.id
  from public.clients c
  join public.clients o on o.groupe_id = c.groupe_id and o.user_id = c.user_id and o.agence_id is null
  where c.id = p_client and c.groupe_id is not null;
$$;
revoke all on function public.societes_du_groupe(uuid) from public, anon, authenticated;

-- Une société, telle que ses documents l'écrivent (en-tête de ses devis et de ses factures).
create or replace function public.societe_espace(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'type', c.type, 'nom', c.nom, 'nif', c.nif, 'nis', c.nis, 'rc', c.rc,
    'article_imposition', c.article_imposition, 'contact', c.contact, 'adresse', c.adresse,
    'telephone', c.telephone, 'email', c.email, 'mode_paiement', c.mode_paiement
  )
  from public.clients c where c.id = p_client;
$$;
revoke all on function public.societe_espace(uuid) from public, anon, authenticated;

-- Le client et son agence, comme avant, et son groupe : son nom et ses sociétés (le client d'abord).
create or replace function public.espace_moi_de(p_client uuid)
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
    'colonnes', jsonb_build_object('prereglage', e.colonnes_prereglage, 'colonnes', to_jsonb(e.colonnes)),
    'groupe', (
      select jsonb_build_object('id', g.id, 'nom', g.nom, 'societes', (
        select coalesce(jsonb_agg(public.societe_espace(s.id) order by s.id = c.id desc, s.nom), '[]'::jsonb)
        from public.clients s where s.id in (select public.societes_du_groupe(c.id))
      ))
      from public.groupes g where g.id = c.groupe_id
    )
  )
  from public.clients c
  left join public.espaces e on e.client_id = c.id
  where c.id = p_client;
$$;
revoke all on function public.espace_moi_de(uuid) from public, anon, authenticated;

create or replace function public.espace_demandes_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'texte', d.texte, 'etat', d.etat, 'date', (d.created_at at time zone 'Africa/Algiers')::date,
    'traitee_le', d.traitee_le, 'campagne', k.nom, 'societe_id', d.client_id, 'societe', s.nom
  ) order by d.created_at desc), '[]'::jsonb)
  from public.demandes d
  join public.clients s on s.id = d.client_id
  left join public.campagnes k on k.id = d.campagne_id
  where d.client_id in (select public.societes_du_groupe(p_client));
$$;
revoke all on function public.espace_demandes_de(uuid) from public, anon, authenticated;

create or replace function public.espace_devis_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', d.id, 'statut', d.statut, 'envoye_le', d.envoye_le, 'repondu_le', d.repondu_le,
      'version', (select max(v.numero) from public.devis_versions v where v.devis_id = d.id)
    )
    || coalesce(
      (select v.contenu - 'client_id' - 'client_nom' from public.devis_versions v where v.devis_id = d.id order by v.numero desc limit 1),
      jsonb_build_object(
        'numero', d.numero, 'date', d.date, 'valable_jusqu', d.valable_jusqu,
        'acompte_pct', d.acompte_pct, 'premiere_echeance', d.premiere_echeance, 'mention_tva', d.mention_tva,
        'total', d.total, 'total_annuel', d.total_annuel,
        'sous_total', d.sous_total, 'remise_globale', d.remise_globale, 'remise_type', d.remise_type, 'remise_valeur', d.remise_valeur,
        'lignes', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'designation', l.designation, 'description', l.description, 'quantite', l.quantite, 'unite', l.unite,
            'prix_unitaire', l.prix_unitaire, 'remise_type', l.remise_type, 'remise_valeur', l.remise_valeur,
            'brut', l.brut, 'remise', l.remise, 'net', l.net
          ) order by l.position), '[]'::jsonb)
          from public.devis_lignes l where l.devis_id = d.id
        ),
        'annuels', (
          select coalesce(jsonb_agg(jsonb_build_object('nom', a.nom, 'prix_an', a.prix_an) order by a.position), '[]'::jsonb)
          from public.devis_annuels a where a.devis_id = d.id
        ),
        'plan', (select x.plan from public.devis x where x.id = d.id)
      )
    )
    || jsonb_build_object('societe', public.societe_espace(d.client_id))
  order by d.date desc, d.created_at desc), '[]'::jsonb)
  from public.devis_vue d
  where d.client_id in (select public.societes_du_groupe(p_client)) and d.statut in ('envoye', 'negociation', 'accepte', 'refuse');
$$;
revoke all on function public.espace_devis_de(uuid) from public, anon, authenticated;

create or replace function public.espace_factures_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'mode_paiement', (select c.mode_paiement from public.clients c where c.id = p_client),
    'factures', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'numero', f.numero, 'objet', f.objet, 'date', f.date, 'echeance', f.echeance, 'mention_tva', f.mention_tva,
        'devis_id', f.devis_id, 'devis_numero', f.devis_numero, 'tranche', f.tranche, 'tranches', f.tranches,
        'total', f.total, 'paye', f.paye, 'timbre', f.timbre, 'reste', f.reste, 'avoir', f.avoir, 'mode_paiement', f.mode_paiement,
        'sous_total', f.sous_total, 'remise_globale', f.remise_globale, 'remise_type', f.remise_type, 'remise_valeur', f.remise_valeur,
        'lignes', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'designation', l.designation, 'description', l.description, 'quantite', l.quantite, 'unite', l.unite,
            'prix_unitaire', l.prix_unitaire, 'remise_type', l.remise_type, 'remise_valeur', l.remise_valeur,
            'brut', l.brut, 'remise', l.remise, 'net', l.net
          ) order by l.position), '[]'::jsonb)
          from public.facture_lignes l where l.facture_id = f.id
        ),
        'paiements', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', p.id, 'date', p.date, 'libelle', p.libelle, 'mode', p.mode, 'montant', p.montant, 'timbre', p.timbre
          ) order by p.date, p.created_at), '[]'::jsonb)
          from public.paiements p where p.facture_id = f.id and p.cheque_statut is distinct from 'rejete'
        ),
        'avoirs', (
          select coalesce(jsonb_agg(jsonb_build_object('numero', v.numero, 'date', v.date, 'montant', v.montant) order by v.date, v.created_at), '[]'::jsonb)
          from public.avoirs v where v.facture_id = f.id
        ),
        'societe', public.societe_espace(f.client_id)
      ) order by f.date desc, f.created_at desc)
      from public.factures_vue f
      where f.client_id in (select public.societes_du_groupe(p_client)) and f.statut = 'validee'
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.espace_factures_de(uuid) from public, anon, authenticated;

-- Les abonnements du groupe, chacun avec sa société, et le prix de chaque élément en DA (mon prix de vente à mon taux).
create or replace function public.espace_abonnements_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'echeance', a.echeance, 'societe_id', a.client_id, 'societe', a.client_nom,
    'elements', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'nom', x.e ->> 'nom', 'devise', x.e ->> 'devise', 'prix', (x.e ->> 'prix')::numeric, 'prix_da', (x.e ->> 'prix_da')::numeric
      ) order by x.rang), '[]'::jsonb)
      from jsonb_array_elements(a.elements) with ordinality as x(e, rang)
    )
  ) order by a.echeance), '[]'::jsonb)
  from public.abonnements_vue a
  where a.client_id in (select public.societes_du_groupe(p_client));
$$;
revoke all on function public.espace_abonnements_de(uuid) from public, anon, authenticated;

create or replace function public.espace_ads_societe(p_client uuid)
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
revoke all on function public.espace_ads_societe(uuid) from public, anon, authenticated;

-- Les Ads du groupe : celles de chaque société (même lecture qu'avant), chaque budget, demande et campagne avec sa société.
-- Les indicateurs cachés sont ceux du client de l'espace.
create or replace function public.espace_ads_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select c.id, c.nom, public.espace_ads_societe(c.id) as a
    from public.clients c
    where c.id in (select public.societes_du_groupe(p_client))
  )
  select jsonb_build_object(
    'budgets', coalesce((
      select jsonb_agg(x.v || jsonb_build_object('societe_id', s.id, 'societe', s.nom) order by x.v ->> 'date' desc, s.id = p_client desc, x.n)
      from s cross join lateral jsonb_array_elements(s.a -> 'budgets') with ordinality as x(v, n)
    ), '[]'::jsonb),
    'demandes', coalesce((
      select jsonb_agg(x.v || jsonb_build_object('societe_id', s.id, 'societe', s.nom) order by x.v ->> 'date' desc, x.n)
      from s cross join lateral jsonb_array_elements(s.a -> 'demandes') with ordinality as x(v, n)
    ), '[]'::jsonb),
    'campagnes', coalesce((
      select jsonb_agg(x.v || jsonb_build_object('societe_id', s.id, 'societe', s.nom) order by s.id = p_client desc, s.nom, x.n)
      from s cross join lateral jsonb_array_elements(s.a -> 'campagnes') with ordinality as x(v, n)
    ), '[]'::jsonb),
    'indicateurs_caches', coalesce((select s.a -> 'indicateurs_caches' from s where s.id = p_client), '[]'::jsonb)
  );
$$;
revoke all on function public.espace_ads_de(uuid) from public, anon, authenticated;

-- L'agence et le rapport d'une fiche : les Ads d'une seule société, comme avant.
create or replace function public.espace_agence_ads(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_ads_societe(public.espace_client_agence(p_client));
$$;

create or replace function public.rapport_public(p_empreinte text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'client', c.nom, 'budget_ads', c.budget_ads, 'agence', p.nom, 'du', l.du, 'au', l.au,
    'ads', public.espace_ads_societe(c.id), 'rattachees', public.rapport_rattachees_de(c.id)
  )
  from public.rapports_liens l
  join public.clients c on c.id = l.client_id and c.user_id = l.user_id
  left join public.profil p on p.user_id = l.user_id
  where l.empreinte = p_empreinte;
$$;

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
      (select s.nom from public.clients s where s.id = m.client_id) as societe,
      m.brief_publie_le,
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
          'brief', pg.brief, 'echeance', pg.echeance, 'blocs', pg.blocs, 'videos', pg.videos, 'visuels', pg.visuels,
          'suivi', pg.suivi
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
    where m.client_id in (select public.societes_du_groupe(p_client))
  ) p;
$$;
revoke all on function public.espace_projets_de(uuid) from public, anon, authenticated;

create or replace function public.espace_accepter_devis(p_devis uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_abonnement uuid;
  v_jour date := (now() at time zone 'Africa/Algiers')::date;
begin
  select d.* into v_devis
    from public.devis d
    where d.id = p_devis
      and d.client_id in (select public.societes_du_groupe(e.client_id) from public.espaces e where e.user_id = (select auth.uid()))
    for update of d;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut = 'accepte' then
    return;
  end if;
  if v_devis.statut not in ('envoye', 'negociation') then
    raise exception 'Ce devis n’attend pas votre accord';
  end if;
  if v_devis.valable_jusqu is not null and v_devis.valable_jusqu < v_jour then
    raise exception 'Cette offre a expiré';
  end if;
  if not public.devis_a_jour(p_devis) then
    raise exception 'Une nouvelle version de ce devis est en préparation : vous pourrez l’accepter dès qu’elle vous sera envoyée';
  end if;

  update public.devis set statut = 'accepte', repondu_le = v_jour where id = p_devis;

  if exists (select 1 from public.devis_annuels where devis_id = p_devis)
     and not exists (select 1 from public.abonnements where devis_id = p_devis) then
    insert into public.abonnements (user_id, client_id, devis_id, echeance)
    values (v_devis.user_id, v_devis.client_id, p_devis, coalesce(v_devis.premiere_echeance, (v_devis.date + interval '1 year')::date))
    returning id into v_abonnement;

    insert into public.abonnement_elements (user_id, abonnement_id, nom, prix_an, cout_an, position)
    select v_devis.user_id, v_abonnement, nom, prix_an, cout_an, position from public.devis_annuels where devis_id = p_devis;
  end if;
end;
$$;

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
    where t.id = p_tache and m.client_id in (select public.societes_du_groupe(v_client));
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

-- Les notifications d'un espace (pour tous les clients) : ce qui s'est passé sur ses projets, ses factures, ses abonnements et
-- ses campagnes, lu dans ses documents. Une notification est nouvelle si elle est arrivée depuis l'ouverture du compte (sa
-- première connexion) et que le compte ne l'a pas encore lue. Les 200 plus récentes. « detail » : le projet d'un livrable, la
-- plateforme d'une campagne ; une échéance d'abonnement est 30 jours après la date de la notification.
create table if not exists public.notifications_lues (
  user_id uuid not null references auth.users (id) on delete cascade,
  cle text not null check (char_length(cle) between 1 and 120),
  lue_le timestamptz not null default now(),
  primary key (user_id, cle)
);
alter table public.notifications_lues enable row level security;
revoke all on table public.notifications_lues from anon, authenticated;

create or replace function public.espace_evenements_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with groupe as (
    select g.id from public.societes_du_groupe(p_client) as g(id)
  ),
  compte as (
    select e.user_id, (coalesce(e.connecte_le, e.invite_le) at time zone 'Africa/Algiers')::date as depuis
    from public.espaces e
    where e.client_id in (select id from groupe)
    order by e.invite_le
    limit 1
  ),
  ev as (
    select 'brief:' || m.id as cle, 'livrable' as genre, m.brief_publie_le as le, m.brief_publie_le as arrivee,
      'Brief'::text as titre, m.nom as detail, null::text as societe, null::numeric as montant, '/espace/projets/' || m.id as lien
    from public.missions m
    where m.client_id in (select id from groupe) and m.brief_publie_le is not null
    union all
    select 'page:' || pg.id, 'livrable', pg.publiee_le, pg.publiee_le, pg.titre, m.nom, null, null, '/espace/projets/' || m.id
    from public.mission_pages pg join public.missions m on m.id = pg.mission_id
    where m.client_id in (select id from groupe) and pg.publiee_le is not null
    union all
    select 'facture:' || f.id, 'facture', f.date, greatest(f.date, (f.created_at at time zone 'Africa/Algiers')::date),
      f.numero, null, s.nom, f.total, '/espace/factures'
    from public.factures_vue f join public.clients s on s.id = f.client_id
    where f.client_id in (select id from groupe) and f.statut = 'validee'
    union all
    select 'paiement:' || p.id, 'paiement', p.date, greatest(p.date, (p.created_at at time zone 'Africa/Algiers')::date),
      f.numero, null, s.nom, p.montant, '/espace/factures'
    from public.paiements p
    join public.factures f on f.id = p.facture_id
    join public.clients s on s.id = f.client_id
    where f.client_id in (select id from groupe) and f.statut = 'validee' and p.cheque_statut is distinct from 'rejete'
    union all
    -- Un abonnement à renouveler : dans les 30 jours de son échéance.
    select 'abonnement:' || a.id || ':' || a.echeance, 'abonnement', a.echeance - 30, a.echeance - 30,
      coalesce((select string_agg(x.nom, ', ' order by x.position) from public.abonnement_elements x where x.abonnement_id = a.id), ''),
      null, s.nom, null, '/espace/abonnements'
    from public.abonnements a join public.clients s on s.id = a.client_id
    where a.client_id in (select id from groupe) and a.echeance - 30 <= (now() at time zone 'Africa/Algiers')::date
    union all
    -- Les résultats d'une campagne terminée, à la fin de sa diffusion.
    select 'resultats:' || k.id, 'resultats', coalesce(k.arretee_le, k.fin), coalesce(k.arretee_le, k.fin),
      k.objectif, k.plateforme, s.nom, public.campagne_resultat(k.id), '/espace/ads'
    from public.campagnes k
    join public.budgets b on b.id = k.budget_id
    join public.clients s on s.id = b.client_id
    where b.client_id in (select id from groupe) and k.etat = 'terminee' and coalesce(k.arretee_le, k.fin) is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'cle', x.cle, 'genre', x.genre, 'le', x.le, 'titre', x.titre, 'detail', x.detail, 'societe', x.societe,
    'montant', x.montant, 'lien', x.lien,
    'nouvelle', coalesce(x.arrivee >= c.depuis and not exists (
      select 1 from public.notifications_lues l where l.user_id = c.user_id and l.cle = x.cle
    ), false)
  ) order by x.le desc, x.cle), '[]'::jsonb)
  from (select * from ev order by le desc, cle limit 200) x
  left join compte c on true;
$$;
revoke all on function public.espace_evenements_de(uuid) from public, anon, authenticated;

create or replace function public.espace_evenements()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_evenements_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;
revoke all on function public.espace_evenements() from public, anon;
grant execute on function public.espace_evenements() to authenticated;

-- Le compte marque une notification comme lue, ou toutes ses nouvelles (p_cle vide). Seulement les siennes.
create or replace function public.espace_evenement_lu(p_cle text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.espaces e where e.user_id = (select auth.uid())) then
    return;
  end if;
  insert into public.notifications_lues (user_id, cle)
  select (select auth.uid()), x ->> 'cle'
  from jsonb_array_elements(coalesce(public.espace_evenements(), '[]'::jsonb)) as x
  where (x ->> 'nouvelle')::boolean and (p_cle is null or x ->> 'cle' = p_cle)
  on conflict do nothing;
end;
$$;
revoke all on function public.espace_evenement_lu(text) from public, anon;
grant execute on function public.espace_evenement_lu(text) to authenticated;

-- La vue client de ma fiche lit aussi ses notifications, et les Ads d'une seule société pour le rapport.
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
    when 'ads_societe' then public.espace_ads_societe(c.id)
    when 'demandes' then public.espace_demandes_de(c.id)
    when 'devis' then public.espace_devis_de(c.id)
    when 'factures' then public.espace_factures_de(c.id)
    when 'abonnements' then public.espace_abonnements_de(c.id)
    when 'emetteur' then public.espace_emetteur_de(c.id)
    when 'projets' then public.espace_projets_de(c.id)
    when 'evenements' then public.espace_evenements_de(c.id)
  end
  from public.clients c
  where c.id = p_client and c.user_id = (select auth.uid());
$$;
revoke all on function public.espace_vue(uuid, text) from public, anon;
grant execute on function public.espace_vue(uuid, text) to authenticated;

commit;
