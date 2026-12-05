-- Le mode de paiement se choisit facture par facture : virement, chèque ou espèces.
-- Vide (les factures d'avant) : c'est celui de la fiche du client qui s'applique, comme avant.

alter table public.factures
  add column if not exists mode_paiement text check (mode_paiement in ('virement', 'cheque', 'especes'));

-- La vue des factures le reprend, en dernière colonne.
create or replace view public.factures_vue with (security_invoker = true) as
select
  f.id, f.user_id, f.numero, f.client_id, f.devis_id, f.date, f.echeance, f.objet, f.mention_tva, f.created_at,
  c.nom as client_nom,
  d.numero as devis_numero,
  t.total,
  p.paye,
  p.timbre,
  (t.total - p.paye - a.avoir) as reste,
  f.abonnement_id,
  f.statut,
  f.tranche,
  f.tranches,
  a.avoir,
  coalesce(f.mode_paiement, c.mode_paiement) as mode_paiement
from public.factures f
join public.clients c on c.id = f.client_id
left join public.devis d on d.id = f.devis_id
cross join lateral (
  select coalesce(sum(l.net), 0)::integer as total from public.facture_lignes l where l.facture_id = f.id
) t
cross join lateral (
  select coalesce(sum(x.montant), 0)::integer as paye, coalesce(sum(x.timbre), 0)::integer as timbre
  from public.paiements x where x.facture_id = f.id and x.cheque_statut is distinct from 'rejete'
) p
cross join lateral (
  select coalesce(sum(v.montant), 0)::integer as avoir from public.avoirs v where v.facture_id = f.id
) a;

-- L'espace du client : chaque facture porte son mode de paiement.
create or replace function public.espace_factures()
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
        'total', f.total, 'paye', f.paye, 'timbre', f.timbre, 'reste', f.reste, 'avoir', f.avoir, 'mode_paiement', f.mode_paiement,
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
