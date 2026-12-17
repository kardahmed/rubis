-- La vue client (17/12/2026, maquette validée) : dans la fiche d'un client, l'onglet « Vue client » montre son espace tel qu'il le voit.
-- Chaque lecture de l'espace passe par une fonction « …_de(p_client) » : celle du client connecté (son compte) l'appelle avec son
-- client, et espace_vue l'appelle pour moi, seulement pour un de mes clients. Les corps sont ceux d'avant, mot pour mot, sauf la
-- façon de trouver le client. espace_ads_de existait déjà.
begin;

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
    'colonnes', jsonb_build_object('prereglage', e.colonnes_prereglage, 'colonnes', to_jsonb(e.colonnes))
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
    'traitee_le', d.traitee_le, 'campagne', k.nom
  ) order by d.created_at desc), '[]'::jsonb)
  from public.demandes d
  left join public.campagnes k on k.id = d.campagne_id
  where d.client_id = p_client;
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
  order by d.date desc, d.created_at desc), '[]'::jsonb)
  from public.devis_vue d
  where d.client_id = p_client and d.statut in ('envoye', 'negociation', 'accepte', 'refuse');
$$;
revoke all on function public.espace_devis_de(uuid) from public, anon, authenticated;

create or replace function public.espace_factures_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with moi as (
    select c.id, c.mode_paiement
    from public.clients c
    where c.id = p_client
  )
  select jsonb_build_object(
    'mode_paiement', (select mode_paiement from moi),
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
        )
      ) order by f.date desc, f.created_at desc)
      from public.factures_vue f join moi on moi.id = f.client_id
      where f.statut = 'validee'
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.espace_factures_de(uuid) from public, anon, authenticated;

create or replace function public.espace_abonnements_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'echeance', a.echeance,
    'elements', (
      select coalesce(jsonb_agg(jsonb_build_object('nom', x.e ->> 'nom', 'devise', x.e ->> 'devise', 'prix', (x.e ->> 'prix')::numeric) order by x.rang), '[]'::jsonb)
      from jsonb_array_elements(a.elements) with ordinality as x(e, rang)
    )
  ) order by a.echeance), '[]'::jsonb)
  from public.abonnements_vue a
  where a.client_id = p_client;
$$;
revoke all on function public.espace_abonnements_de(uuid) from public, anon, authenticated;

create or replace function public.espace_emetteur_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nom', p.nom, 'activite', p.activite, 'adresse', p.adresse, 'telephone', p.telephone, 'email', p.email,
    'nif', p.nif, 'nin', p.nin, 'carte_numero', p.carte_numero, 'article_imposition', p.article_imposition,
    'banque', p.banque, 'rib', p.rib, 'ordre_cheque', p.ordre_cheque, 'mention_tva', p.mention_tva,
    'timbre_1', p.timbre_1, 'timbre_2', p.timbre_2, 'timbre_3', p.timbre_3, 'logo', p.logo
  )
  from public.clients c
  left join public.espaces e on e.client_id = c.id
  join public.profil p on p.user_id = coalesce(e.gerant, c.user_id)
  where c.id = p_client;
$$;
revoke all on function public.espace_emetteur_de(uuid) from public, anon, authenticated;

create or replace function public.espace_moi()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_moi_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;

create or replace function public.espace_demandes()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_demandes_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;

create or replace function public.espace_devis()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_devis_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;

create or replace function public.espace_factures()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_factures_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;

create or replace function public.espace_abonnements()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_abonnements_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;

create or replace function public.espace_emetteur()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_emetteur_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;

-- Moi, sur la fiche d'un de mes clients : ce que son espace montre. Rien pour un client qui n'est pas à moi, ni pour un compte client.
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
  end
  from public.clients c
  where c.id = p_client and c.user_id = (select auth.uid());
$$;
revoke all on function public.espace_vue(uuid, text) from public, anon;
grant execute on function public.espace_vue(uuid, text) to authenticated;

commit;
