-- Suivi des chèques : reçu, déposé à la banque, puis encaissé ou rejeté.
-- Un chèque rejeté ne compte plus comme payé : son montant redevient à payer sur la facture.

alter table public.paiements
  add column cheque_statut text check (cheque_statut in ('recu', 'depose', 'encaisse', 'rejete')),
  add column depot_date date,
  add column depot_banque text not null default '',
  add column depot_justificatif text not null default '',
  add column encaisse_date date,
  add column rejet_date date,
  add column rejet_motif text not null default '',
  add column rejet_justificatif text not null default '';

-- Les chèques déjà enregistrés sont encaissés : ils figurent sur le relevé.
update public.paiements set cheque_statut = 'encaisse', encaisse_date = date where mode = 'cheque';

-- Un nouveau chèque commence à « Reçu » ; les autres modes n'ont pas de suivi.
create function public.suivi_cheque_par_defaut()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.mode = 'cheque' then
    new.cheque_statut := coalesce(new.cheque_statut, 'recu');
  else
    new.cheque_statut := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.suivi_cheque_par_defaut() from public, anon;

create trigger paiements_suivi_cheque
  before insert or update of mode, cheque_statut on public.paiements
  for each row execute function public.suivi_cheque_par_defaut();

alter table public.paiements
  add constraint paiements_suivi_cheque check ((mode = 'cheque') = (cheque_statut is not null));

-- Le reste à payer ne compte pas les chèques rejetés.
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
  a.avoir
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

-- Le journal des paiements porte les nouvelles colonnes ; les chèques rejetés sont écartés à la lecture des encaissements.
-- Les colonnes d'origine gardent leur place ; les nouvelles viennent à la fin.
create or replace view public.paiements_vue with (security_invoker = true) as
select
  p.id, p.user_id, p.facture_id, p.date, p.libelle, p.mode, p.montant, p.timbre,
  p.cheque_numero, p.cheque_banque, p.cheque_date, p.justificatif, p.created_at,
  f.numero as facture_numero, f.client_id, c.nom as client_nom,
  p.cheque_statut, p.depot_date, p.depot_banque, p.depot_justificatif,
  p.encaisse_date, p.rejet_date, p.rejet_motif, p.rejet_justificatif
from public.paiements p
join public.factures f on f.id = p.facture_id
join public.clients c on c.id = f.client_id;

-- Avoir : le reste à payer ne compte pas les chèques rejetés.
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
  select coalesce(sum(net), 0) into v_total from public.facture_lignes where facture_id = new.facture_id;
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
