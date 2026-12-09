-- Corriger une facture émise (demandé le 09/12/2026) : un avoir annule la facture, une nouvelle facture la remplace,
-- d'un coup. Les paiements et les frais de l'ancienne passent sur la nouvelle. Une facture remplacée ne compte plus
-- dans ce qui est facturé sur son devis.

alter table public.factures add column if not exists remplacee_par uuid references public.factures (id) on delete set null;

create or replace view public.devis_vue with (security_invoker = true) as
select
  d.id, d.user_id, d.numero, d.client_id, d.date, d.valable_jusqu, d.statut, d.acompte_pct, d.premiere_echeance,
  d.mention_tva, d.envoye_le, d.repondu_le, d.created_at,
  c.nom as client_nom,
  (s.nets - r.montant) as total,
  coalesce((select sum(a.prix_an) from public.devis_annuels a where a.devis_id = d.id), 0)::integer as total_annuel,
  (select f.id from public.factures f where f.devis_id = d.id and f.remplacee_par is null order by f.created_at, f.tranche limit 1) as facture_id,
  (select f.numero from public.factures f where f.devis_id = d.id and f.remplacee_par is null order by f.created_at, f.tranche limit 1) as facture_numero,
  (select l.designation from public.devis_lignes l where l.devis_id = d.id order by l.position limit 1) as objet,
  (select count(*) from public.factures f where f.devis_id = d.id and f.remplacee_par is null)::integer as nb_factures,
  (select count(*) from public.factures f where f.devis_id = d.id and f.remplacee_par is null and f.statut = 'validee')::integer as nb_validees,
  coalesce((select sum(l.net) from public.facture_lignes l join public.factures f on f.id = l.facture_id
            where f.devis_id = d.id and f.remplacee_par is null and f.statut = 'validee'), 0)::integer as montant_valide,
  coalesce((select sum(l.net) from public.facture_lignes l join public.factures f on f.id = l.facture_id
            where f.devis_id = d.id and f.remplacee_par is null), 0)::integer as montant_facture,
  s.nets as sous_total,
  r.montant as remise_globale,
  d.remise_type,
  d.remise_valeur
from public.devis d
join public.clients c on c.id = d.client_id
cross join lateral (
  select coalesce((select sum(l.net) from public.devis_lignes l where l.devis_id = d.id), 0)::integer as nets
) s
cross join lateral (
  select case
    when d.remise_type = 'pct' then round(s.nets * least(d.remise_valeur, 100) / 100)::integer
    when d.remise_type = 'da' then least(round(d.remise_valeur)::integer, s.nets)
    else 0
  end as montant
) r;

create or replace function public.facturer_devis(p_id uuid, p_factures jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_nombre integer;
  v_deja integer;
  v_reste integer;
  v_somme integer;
  v_f jsonb;
  v_rang integer;
  v_facture uuid;
begin
  select * into v_devis from public.devis where id = p_id for update;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut <> 'accepte' then
    raise exception 'Seul un devis accepté se facture';
  end if;

  v_nombre := jsonb_array_length(coalesce(p_factures, '[]'::jsonb));
  select count(*) into v_rang from public.factures where devis_id = p_id and remplacee_par is null;
  if v_nombre < 1 or v_rang + v_nombre > 12 then
    raise exception 'Un devis se facture en 12 tranches au plus';
  end if;

  select coalesce(sum(l.net), 0) into v_deja
  from public.facture_lignes l join public.factures f on f.id = l.facture_id where f.devis_id = p_id and f.remplacee_par is null;
  select v.total - v_deja into v_reste from public.devis_vue v where v.id = p_id;
  if v_reste <= 0 then
    raise exception 'Ce devis est déjà facturé';
  end if;
  select coalesce(sum((l ->> 'net')::integer), 0) into v_somme
  from jsonb_array_elements(p_factures) as f, jsonb_array_elements(coalesce(f -> 'lignes', '[]'::jsonb)) as l;
  if v_somme <> v_reste then
    raise exception 'Les tranches font % DA alors qu’il reste % DA à facturer', v_somme, v_reste;
  end if;

  for v_f in select t.f from jsonb_array_elements(p_factures) with ordinality as t(f, n) order by t.n loop
    v_rang := v_rang + 1;
    if jsonb_array_length(coalesce(v_f -> 'lignes', '[]'::jsonb)) = 0 then
      raise exception 'Chaque tranche a au moins une ligne';
    end if;

    insert into public.factures (statut, client_id, devis_id, date, echeance, objet, mention_tva, tranche, tranches)
    values (
      'brouillon', v_devis.client_id, p_id,
      (v_f ->> 'date')::date, (v_f ->> 'echeance')::date,
      coalesce(v_f ->> 'objet', ''), coalesce(v_f ->> 'mention_tva', ''),
      v_rang, 12
    )
    returning id into v_facture;

    insert into public.facture_lignes
      (facture_id, service_id, designation, description, quantite, unite, prix_unitaire, remise_type, remise_valeur, brut, remise, net, position)
    select v_facture, x.service_id, x.designation, coalesce(x.description, ''), x.quantite, coalesce(x.unite, ''), x.prix_unitaire,
           x.remise_type, coalesce(x.remise_valeur, 0), x.brut, x.remise, x.net, x.position
    from jsonb_to_recordset(v_f -> 'lignes') as x(
      service_id uuid, designation text, description text, quantite numeric, unite text, prix_unitaire integer,
      remise_type text, remise_valeur numeric, brut integer, remise integer, net integer, position integer
    );
  end loop;

  perform public.numeroter_tranches(p_id);
  return v_nombre;
end;
$$;


create or replace function public.numeroter_tranches(p_devis uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.factures f set tranche = r.rang, tranches = r.nombre
  from (
    select x.id,
           (row_number() over (order by x.tranche nulls last, x.created_at, x.id))::integer as rang,
           (count(*) over ())::integer as nombre
    from public.factures x where x.devis_id = p_devis and x.remplacee_par is null
  ) r
  where f.id = r.id and (f.tranche is distinct from r.rang or f.tranches is distinct from r.nombre);
$$;

create or replace function public.corriger_facture(p_facture uuid, p_date date, p_echeance date, p_motif text, p_lignes jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old public.factures%rowtype;
  v_new uuid;
  v_total integer;
  v_paye integer;
  v_ancien integer;
  v_avoirs integer;
begin
  select * into v_old from public.factures where id = p_facture for update;
  if v_old.id is null then
    raise exception 'Facture introuvable';
  end if;
  if v_old.statut <> 'validee' then
    raise exception 'Seule une facture émise se corrige';
  end if;
  if v_old.remplacee_par is not null then
    raise exception 'Cette facture est déjà corrigée';
  end if;
  if exists (select 1 from public.budgets b where b.facture_id = p_facture) then
    raise exception 'Facture liée à un budget payé d’avance';
  end if;
  if jsonb_array_length(coalesce(p_lignes, '[]'::jsonb)) = 0 then
    raise exception 'La facture corrigée a au moins une ligne';
  end if;
  if p_echeance < p_date then
    raise exception 'L’échéance précède la date';
  end if;

  insert into public.factures (statut, client_id, devis_id, date, echeance, objet, mention_tva, tranche, tranches, mode_paiement, projet_id)
  values ('brouillon', v_old.client_id, v_old.devis_id, p_date, p_echeance, v_old.objet, v_old.mention_tva, v_old.tranche, v_old.tranches, v_old.mode_paiement, v_old.projet_id)
  returning id into v_new;

  insert into public.facture_lignes
    (facture_id, service_id, designation, description, quantite, unite, prix_unitaire, remise_type, remise_valeur, brut, remise, net, position)
  select v_new, x.service_id, x.designation, coalesce(x.description, ''), x.quantite, coalesce(x.unite, ''), x.prix_unitaire,
         x.remise_type, coalesce(x.remise_valeur, 0), x.brut, x.remise, x.net, x.position
  from jsonb_to_recordset(p_lignes) as x(
    service_id uuid, designation text, description text, quantite numeric, unite text, prix_unitaire integer,
    remise_type text, remise_valeur numeric, brut integer, remise integer, net integer, position integer
  );

  perform public.valider_facture(v_new);

  select coalesce(sum(net), 0) into v_total from public.facture_lignes where facture_id = v_new;
  select coalesce(sum(montant), 0) into v_paye from public.paiements where facture_id = p_facture;
  if v_paye > v_total then
    raise exception 'Les paiements reçus (% DA) dépassent la facture corrigée (% DA)', v_paye, v_total;
  end if;
  update public.paiements set facture_id = v_new where facture_id = p_facture;
  update public.mouvements set facture_id = v_new where facture_id = p_facture;
  update public.factures set remplacee_par = v_new where id = p_facture;

  select coalesce(sum(net), 0) into v_ancien from public.facture_lignes where facture_id = p_facture;
  select coalesce(sum(montant), 0) into v_avoirs from public.avoirs where facture_id = p_facture;
  if v_ancien - v_avoirs > 0 then
    insert into public.avoirs (facture_id, numero, date, montant, motif)
    values (p_facture, '', p_date, v_ancien - v_avoirs, left(coalesce(p_motif, ''), 240));
  end if;
  return v_new;
end;
$$;
revoke execute on function public.corriger_facture(uuid, date, date, text, jsonb) from public, anon;
grant execute on function public.corriger_facture(uuid, date, date, text, jsonb) to authenticated;
