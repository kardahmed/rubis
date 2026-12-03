-- Refacturer plusieurs abonnements d'un même client en une seule facture.
-- Une ligne par élément, en DA au taux du jour ; chaque échéance avance d'un an.
create or replace function public.facturer_abonnements(p_ids uuid[], p_date date, p_echeance date, p_mention text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_clients int;
  v_client uuid;
  v_nombre int;
  v_facture uuid;
  v_echeances text;
begin
  select count(distinct client_id), min(client_id::text)::uuid, count(*)
    into v_clients, v_client, v_nombre
  from public.abonnements_vue where id = any(p_ids);
  select string_agg(to_char(e, 'DD/MM/YYYY'), ', ' order by e) into v_echeances
  from (select distinct echeance as e from public.abonnements where id = any(p_ids)) d;

  if v_nombre = 0 or v_nombre <> cardinality(p_ids) then
    raise exception 'Abonnement introuvable';
  end if;
  if v_clients > 1 then
    raise exception 'Une facture ne porte qu’un seul client';
  end if;
  if exists (select 1 from public.abonnements_vue where id = any(p_ids) and sans_taux) then
    raise exception 'Saisis le taux du dollar dans Mes informations';
  end if;
  if not exists (select 1 from public.abonnements_vue where id = any(p_ids) and jsonb_array_length(elements) > 0) then
    raise exception 'Ces abonnements n’ont aucun élément';
  end if;

  insert into public.factures (numero, client_id, date, echeance, objet, mention_tva)
  values (
    public.prendre_numero('facture'), v_client, p_date, p_echeance,
    'Renouvellement annuel, échéance' || case when v_nombre > 1 then 's' else '' end || ' du ' || v_echeances,
    coalesce(p_mention, '')
  )
  returning id into v_facture;

  insert into public.facture_lignes (facture_id, designation, description, quantite, unite, prix_unitaire, brut, remise, net, position)
  select v_facture, l.e ->> 'nom', 'Renouvellement pour un an', 1, '',
         (l.e ->> 'prix_da')::integer, (l.e ->> 'prix_da')::integer, 0, (l.e ->> 'prix_da')::integer,
         (row_number() over (order by a.echeance, a.id, l.n) - 1)::integer
  from public.abonnements_vue a
  cross join lateral jsonb_array_elements(a.elements) with ordinality as l(e, n)
  where a.id = any(p_ids);

  -- Une seule facture : on la rattache au premier abonnement.
  update public.factures set abonnement_id = (select id from public.abonnements_vue where id = any(p_ids) order by echeance, id limit 1)
  where id = v_facture;
  update public.abonnements set echeance = (echeance + interval '1 year')::date where id = any(p_ids);
  return v_facture;
end;
$$;
