-- Chaque refacturation a son propre taux du dollar, saisi au moment de facturer et gardé sur la facture.
alter table public.factures add column taux_dollar numeric(12, 2) check (taux_dollar is null or taux_dollar > 0);

drop function if exists public.facturer_abonnements(uuid[], date, date, text);

create or replace function public.facturer_abonnements(p_ids uuid[], p_date date, p_echeance date, p_mention text, p_taux numeric)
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
  v_dollars boolean;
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
  if not exists (select 1 from public.abonnements_vue where id = any(p_ids) and jsonb_array_length(elements) > 0) then
    raise exception 'Ces abonnements n’ont aucun élément';
  end if;
  select coalesce(bool_or(l.e ->> 'devise' = 'USD'), false) into v_dollars
  from public.abonnements_vue a cross join lateral jsonb_array_elements(a.elements) as l(e)
  where a.id = any(p_ids);
  if v_dollars and (p_taux is null or p_taux <= 0) then
    raise exception 'Saisis le taux du dollar de cette facture';
  end if;

  insert into public.factures (numero, client_id, date, echeance, objet, mention_tva, taux_dollar)
  values (
    public.prendre_numero('facture'), v_client, p_date, p_echeance,
    'Renouvellement annuel, échéance' || case when v_nombre > 1 then 's' else '' end || ' du ' || v_echeances,
    coalesce(p_mention, ''),
    case when v_dollars then p_taux end
  )
  returning id into v_facture;

  -- Montant de chaque ligne en DA : les dollars au taux de cette facture.
  insert into public.facture_lignes (facture_id, designation, description, quantite, unite, prix_unitaire, brut, remise, net, position)
  select v_facture, x.nom, 'Renouvellement pour un an', 1, '', x.montant, x.montant, 0, x.montant, x.position
  from (
    select l.e ->> 'nom' as nom,
           (case when l.e ->> 'devise' = 'USD' then round((l.e ->> 'prix')::numeric * p_taux) else round((l.e ->> 'prix')::numeric) end)::integer as montant,
           (row_number() over (order by a.echeance, a.id, l.n) - 1)::integer as position
    from public.abonnements_vue a
    cross join lateral jsonb_array_elements(a.elements) with ordinality as l(e, n)
    where a.id = any(p_ids)
  ) x;

  -- Une seule facture : on la rattache au premier abonnement.
  update public.factures set abonnement_id = (select id from public.abonnements_vue where id = any(p_ids) order by echeance, id limit 1)
  where id = v_facture;
  update public.abonnements set echeance = (echeance + interval '1 year')::date where id = any(p_ids);
  return v_facture;
end;
$$;
