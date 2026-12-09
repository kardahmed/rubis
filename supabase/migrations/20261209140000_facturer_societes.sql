-- Facturer un devis : chaque facture peut aller à une autre société du groupe du client (demandé le 09/12/2026),
-- et le nombre de factures est libre (jusqu'à 30).

alter table public.factures drop constraint if exists factures_rang_de_tranche;
alter table public.factures add constraint factures_rang_de_tranche check (
  (tranche is null and tranches is null) or (tranches between 1 and 30 and tranche between 1 and tranches)
);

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
  v_client uuid;
  v_groupe uuid;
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
  if v_nombre < 1 or v_rang + v_nombre > 30 then
    raise exception 'Un devis se facture en 30 factures au plus';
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

  select groupe_id into v_groupe from public.clients where id = v_devis.client_id;

  for v_f in select t.f from jsonb_array_elements(p_factures) with ordinality as t(f, n) order by t.n loop
    v_rang := v_rang + 1;
    -- La société facturée : celle du devis, ou une autre société du même groupe (le client choisit).
    v_client := coalesce(nullif(v_f ->> 'client_id', '')::uuid, v_devis.client_id);
    if v_client <> v_devis.client_id and (v_groupe is null or not exists (
      select 1 from public.clients c where c.id = v_client and c.groupe_id = v_groupe
    )) then
      raise exception 'La société facturée doit être du groupe du client';
    end if;
    if jsonb_array_length(coalesce(v_f -> 'lignes', '[]'::jsonb)) = 0 then
      raise exception 'Chaque tranche a au moins une ligne';
    end if;

    insert into public.factures (statut, client_id, devis_id, date, echeance, objet, mention_tva, tranche, tranches)
    values (
      'brouillon', v_client, p_id,
      (v_f ->> 'date')::date, (v_f ->> 'echeance')::date,
      coalesce(v_f ->> 'objet', ''), coalesce(v_f ->> 'mention_tva', ''),
      v_rang, 30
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
