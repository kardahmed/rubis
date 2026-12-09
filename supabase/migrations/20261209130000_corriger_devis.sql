-- Corriger une facture : le devis d'origine suit le nouveau montant (demandé le 09/12/2026).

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
  v_sous integer;
  v_cible integer;
  v_pos integer;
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

  -- Le devis suit la facture corrigée (demandé le 09/12/2026) : son total bouge de l'écart. La remise sur le total
  -- absorbe l'écart ; si elle ne suffit pas, une ligne « Ajustement » s'ajoute au devis.
  select coalesce(sum(net), 0) into v_ancien from public.facture_lignes where facture_id = p_facture;
  if v_old.devis_id is not null and v_total <> v_ancien then
    select v.sous_total, v.total + (v_total - v_ancien) into v_sous, v_cible from public.devis_vue v where v.id = v_old.devis_id;
    if v_cible <= v_sous then
      update public.devis set remise_type = case when v_sous - v_cible > 0 then 'da' end, remise_valeur = v_sous - v_cible where id = v_old.devis_id;
    else
      select coalesce(max(position), -1) + 1 into v_pos from public.devis_lignes where devis_id = v_old.devis_id;
      insert into public.devis_lignes (devis_id, designation, description, quantite, unite, prix_unitaire, remise_type, remise_valeur, brut, remise, net, position)
      values (v_old.devis_id, 'Ajustement', 'Selon la facture corrigée', 1, '', v_cible - v_sous, null, 0, v_cible - v_sous, 0, v_cible - v_sous, v_pos);
      update public.devis set remise_type = null, remise_valeur = 0 where id = v_old.devis_id;
    end if;
  end if;

  select coalesce(sum(montant), 0) into v_avoirs from public.avoirs where facture_id = p_facture;
  if v_ancien - v_avoirs > 0 then
    insert into public.avoirs (facture_id, numero, date, montant, motif)
    values (p_facture, '', p_date, v_ancien - v_avoirs, left(coalesce(p_motif, ''), 240));
  end if;
  return v_new;
end;
$$;
