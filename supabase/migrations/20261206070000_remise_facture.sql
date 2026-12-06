-- Remise sur le total d'une facture (demandée le 06/12/2026, comme celle des devis) : les lignes gardent leur prix,
-- la remise s'écrit à la fin. En DA ou en pourcentage, posée sur un brouillon (une facture validée ne change plus).

-- 1. Les réglages de la remise. Une facture issue d'un devis n'en a pas : la remise se pose sur le devis,
--    et ce qui reste à facturer du devis se compte sur les lignes de ses factures.
alter table public.factures
  add column if not exists remise_type text,
  add column if not exists remise_valeur numeric(12, 2) not null default 0;
alter table public.factures drop constraint if exists factures_remise_check;
alter table public.factures add constraint factures_remise_check check (
  remise_valeur >= 0
  and (remise_type is null or remise_type in ('pct', 'da'))
  and (remise_type is distinct from 'pct' or remise_valeur <= 100)
  and (devis_id is null or remise_type is null)
);

-- 2. La vue des factures : « total » devient le total après la remise (reste à payer, listes, espace du client suivent).
--    Mêmes colonnes dans le même ordre, puis le sous-total, le montant de la remise et ses réglages.
create or replace view public.factures_vue with (security_invoker = true) as
select
  f.id, f.user_id, f.numero, f.client_id, f.devis_id, f.date, f.echeance, f.objet, f.mention_tva, f.created_at,
  c.nom as client_nom,
  d.numero as devis_numero,
  (t.nets - r.montant) as total,
  p.paye,
  p.timbre,
  (t.nets - r.montant - p.paye - a.avoir) as reste,
  f.abonnement_id,
  f.statut,
  f.tranche,
  f.tranches,
  a.avoir,
  coalesce(f.mode_paiement, c.mode_paiement) as mode_paiement,
  f.projet_id,
  t.nets as sous_total,
  r.montant as remise_globale,
  f.remise_type,
  f.remise_valeur
from public.factures f
join public.clients c on c.id = f.client_id
left join public.devis d on d.id = f.devis_id
cross join lateral (
  select coalesce(sum(l.net), 0)::integer as nets from public.facture_lignes l where l.facture_id = f.id
) t
cross join lateral (
  select case
    when f.remise_type = 'pct' then round(t.nets * least(f.remise_valeur, 100) / 100)::integer
    when f.remise_type = 'da' then least(round(f.remise_valeur)::integer, t.nets)
    else 0
  end as montant
) r
cross join lateral (
  select coalesce(sum(x.montant), 0)::integer as paye, coalesce(sum(x.timbre), 0)::integer as timbre
  from public.paiements x where x.facture_id = f.id and x.cheque_statut is distinct from 'rejete'
) p
cross join lateral (
  select coalesce(sum(v.montant), 0)::integer as avoir from public.avoirs v where v.facture_id = f.id
) a;

-- 3. Valider un brouillon : son total après la remise doit dépasser 0 DA.
create or replace function public.valider_facture(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_statut text;
  v_total integer;
  v_numero text;
begin
  select statut into v_statut from public.factures where id = p_id for update;
  if v_statut is null then
    raise exception 'Facture introuvable';
  end if;
  if v_statut <> 'brouillon' then
    raise exception 'Cette facture est déjà validée';
  end if;
  select total into v_total from public.factures_vue where id = p_id;
  if coalesce(v_total, 0) <= 0 then
    raise exception 'Le total de la facture doit dépasser 0 DA';
  end if;

  v_numero := public.prendre_numero('facture');
  update public.factures set statut = 'validee', numero = v_numero where id = p_id;
  return v_numero;
end;
$$;

-- 4. Un avoir ne dépasse pas ce qui reste à payer, remise ôtée (les chèques rejetés ne comptent pas).
create or replace function public.controler_avoir()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_statut text;
  v_total integer;
  v_paye integer;
  v_avoirs integer;
begin
  select statut into v_statut from public.factures where id = new.facture_id for update;
  if v_statut is null then
    raise exception 'Facture introuvable';
  end if;
  if v_statut <> 'validee' then
    raise exception 'Un avoir se fait sur une facture validée';
  end if;
  if new.date is null then
    raise exception 'Saisis la date de l’avoir';
  end if;
  select total into v_total from public.factures_vue where id = new.facture_id;
  select coalesce(sum(montant), 0) into v_paye from public.paiements where facture_id = new.facture_id and cheque_statut is distinct from 'rejete';
  select coalesce(sum(montant), 0) into v_avoirs from public.avoirs where facture_id = new.facture_id;
  if new.montant is null or new.montant <= 0 then
    raise exception 'Le montant de l’avoir doit dépasser 0 DA';
  end if;
  if new.montant > v_total - v_paye - v_avoirs then
    raise exception 'L’avoir dépasse ce qui reste à payer sur la facture';
  end if;
  new.numero := public.prendre_numero('avoir');
  new.motif := left(coalesce(new.motif, ''), 240);
  new.created_at := now();
  return new;
end;
$$;

-- 5. L'espace du client : ses factures portent le sous-total et la remise (le total, lui, est déjà après la remise).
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
