-- Devis, plan (maquette validée le 05/12/2026) : une page de plan, à part, après le devis, pour les devis qui en ont besoin.
-- Titre, sous-titre, introduction, étapes, ce que le client prépare : un seul objet, vérifié par l'application. Vide : pas de plan.
alter table public.devis
  add column if not exists plan jsonb check (plan is null or (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 60000));

-- Le client reçoit le plan avec ses devis : le PDF de son espace est le même que le tien.
create or replace function public.espace_devis()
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
    ),
    'plan', (select x.plan from public.devis x where x.id = d.id)
  ) order by d.date desc, d.created_at desc), '[]'::jsonb)
  from public.devis_vue d
  join public.espaces e on e.client_id = d.client_id
  where e.user_id = (select auth.uid()) and d.statut in ('envoye', 'accepte', 'refuse');
$$;

