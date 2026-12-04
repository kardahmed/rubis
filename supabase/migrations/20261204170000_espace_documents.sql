-- Outil central de l'agence, lot 5 : dans l'espace d'un client, ses devis (à accepter), ses factures et ses paiements,
-- ses prestations et ses abonnements. Tout ce qui sort d'ici figure déjà sur ses devis et ses factures :
-- jamais mes coûts, mes frais ni ma marge.

-- Ses devis envoyés, acceptés ou refusés (jamais mes brouillons), avec leurs lignes et leurs paiements annuels.
create function public.espace_devis()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'numero', d.numero, 'date', d.date, 'valable_jusqu', d.valable_jusqu, 'statut', d.statut,
    'acompte_pct', d.acompte_pct, 'premiere_echeance', d.premiere_echeance, 'mention_tva', d.mention_tva,
    'envoye_le', d.envoye_le, 'repondu_le', d.repondu_le, 'total', d.total, 'total_annuel', d.total_annuel,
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
    )
  ) order by d.date desc, d.created_at desc), '[]'::jsonb)
  from public.devis_vue d
  join public.espaces e on e.client_id = d.client_id
  where e.user_id = (select auth.uid()) and d.statut in ('envoye', 'accepte', 'refuse');
$$;

-- Le client accepte un devis envoyé, tant que l'offre est valable. Son accord est daté ;
-- les paiements annuels du devis deviennent son abonnement, comme quand je l'accepte moi-même.
create function public.espace_accepter_devis(p_devis uuid)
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
    from public.devis d join public.espaces e on e.client_id = d.client_id
    where d.id = p_devis and e.user_id = (select auth.uid())
    for update of d;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut = 'accepte' then
    return;
  end if;
  if v_devis.statut <> 'envoye' then
    raise exception 'Ce devis n’attend pas votre accord';
  end if;
  if v_devis.valable_jusqu is not null and v_devis.valable_jusqu < v_jour then
    raise exception 'Cette offre a expiré';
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

-- Ses factures validées, avec leurs lignes, leurs paiements (sauf les chèques rejetés) et leurs avoirs.
create function public.espace_factures()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with moi as (
    select c.id, c.mode_paiement
    from public.espaces e join public.clients c on c.id = e.client_id
    where e.user_id = (select auth.uid())
  )
  select jsonb_build_object(
    'mode_paiement', (select mode_paiement from moi),
    'factures', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'numero', f.numero, 'objet', f.objet, 'date', f.date, 'echeance', f.echeance, 'mention_tva', f.mention_tva,
        'devis_id', f.devis_id, 'devis_numero', f.devis_numero, 'tranche', f.tranche, 'tranches', f.tranches,
        'total', f.total, 'paye', f.paye, 'timbre', f.timbre, 'reste', f.reste, 'avoir', f.avoir,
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

-- Ses abonnements : chaque élément avec son prix par an dans sa devise, et la prochaine échéance. Sans mon prix d'achat.
create function public.espace_abonnements()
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
  join public.espaces e on e.client_id = a.client_id
  where e.user_id = (select auth.uid());
$$;

-- Ce qui figure en tête et en pied de ses devis et de ses factures : mes coordonnées et mes identifiants.
create function public.espace_emetteur()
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
  from public.espaces e
  join public.profil p on p.user_id = e.gerant
  where e.user_id = (select auth.uid());
$$;

revoke execute on function
  public.espace_devis(), public.espace_accepter_devis(uuid), public.espace_factures(), public.espace_abonnements(), public.espace_emetteur()
  from public, anon;
grant execute on function
  public.espace_devis(), public.espace_accepter_devis(uuid), public.espace_factures(), public.espace_abonnements(), public.espace_emetteur()
  to authenticated;
