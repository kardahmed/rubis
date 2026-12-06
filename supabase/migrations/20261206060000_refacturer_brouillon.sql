-- Refacturer crée un BROUILLON (demandé le 06/12/2026, « dès maintenant ») : on ajoute à la facture d'un renouvellement
-- un autre service (une maintenance…) avant de la valider, pour que le client paie tout en une fois.
-- Les échéances avancent toujours à la création ; si le brouillon est supprimé, elles reviennent d'un an en arrière.

-- Les abonnements qu'une facture renouvelle, tous (abonnement_id ne garde que le premier).
alter table public.factures add column if not exists refacture uuid[];

create or replace function public.facturer_abonnements(p_ids uuid[], p_date date, p_echeance date, p_mention text, p_taux numeric, p_remises jsonb default '[]'::jsonb, p_marge numeric default null)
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
  v_remises jsonb := case when jsonb_typeof(p_remises) = 'array' then p_remises else '[]'::jsonb end;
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

  -- Un brouillon, sans numéro : il prend le sien à la validation, après qu'on y a ajouté, si besoin, d'autres services.
  insert into public.factures (numero, statut, client_id, date, echeance, objet, mention_tva, taux_dollar, refacture)
  values (
    null, 'brouillon', v_client, p_date, p_echeance,
    'Renouvellement annuel, échéance' || case when v_nombre > 1 then 's' else '' end || ' du ' || v_echeances,
    coalesce(p_mention, ''),
    case when v_dollars then p_taux end,
    p_ids
  )
  returning id into v_facture;

  -- Chaque ligne : la période couverte (un an à partir de l'échéance), le montant en DA au taux de cette facture,
  -- puis sa remise : un pourcentage du montant, ou des dinars (jamais plus que le montant).
  insert into public.facture_lignes (facture_id, designation, description, quantite, unite, prix_unitaire, remise_type, remise_valeur, brut, remise, net, position)
  select v_facture, y.nom, y.periode, 1, '', y.montant, y.rtype, y.rvaleur, y.montant, y.remise, y.montant - y.remise, y.position
  from (
    select x.*,
           r.rtype,
           coalesce(r.rvaleur, 0) as rvaleur,
           case when r.rtype = 'pct' then round(x.montant * r.rvaleur / 100)::integer
                when r.rtype = 'da' then least(round(r.rvaleur)::integer, x.montant)
                else 0 end as remise
    from (
      select a.id as abonnement_id,
             l.n::integer as n,
             l.e ->> 'nom' as nom,
             'Période du ' || to_char(a.echeance, 'DD/MM/YYYY') || ' au ' || to_char(a.echeance + interval '1 year' - interval '1 day', 'DD/MM/YYYY') as periode,
             (case when l.e ->> 'devise' = 'USD' then round(p.prix * p_taux) else round(p.prix) end)::integer as montant,
             (row_number() over (order by a.echeance, a.id, l.n) - 1)::integer as position
      from public.abonnements_vue a
      cross join lateral jsonb_array_elements(a.elements) with ordinality as l(e, n)
      -- Le prix de l'élément : avec la marge de cette facture quand elle est donnée et que le prix est calculé
      -- (achat + frais de transaction + marge sur l'achat) ; un prix saisi à la main ne change pas.
      cross join lateral (
        select case when p_marge is not null and (l.e ->> 'prix_an') is null
                    then (l.e ->> 'achat')::numeric + (l.e ->> 'transaction')::numeric + round((l.e ->> 'achat')::numeric * greatest(p_marge, 0) / 100, 2)
                    else (l.e ->> 'prix')::numeric end as prix
      ) p
      where a.id = any(p_ids)
    ) x
    left join lateral (
      select case when j ->> 'type' in ('pct', 'da') then j ->> 'type' end as rtype,
             case when j ->> 'type' = 'pct' then least(greatest((j ->> 'valeur')::numeric, 0), 100)
                  when j ->> 'type' = 'da' then greatest(round((j ->> 'valeur')::numeric), 0)
                  else 0 end as rvaleur
      from jsonb_array_elements(v_remises) as j
      where j ->> 'id' = x.abonnement_id::text and (j ->> 'n')::integer = x.n
      limit 1
    ) r on true
  ) y;

  -- Une seule facture : on la rattache au premier abonnement.
  update public.factures set abonnement_id = (select id from public.abonnements_vue where id = any(p_ids) order by echeance, id limit 1)
  where id = v_facture;
  update public.abonnements set echeance = (echeance + interval '1 year')::date where id = any(p_ids);
  return v_facture;
end;
$$;
revoke execute on function public.facturer_abonnements(uuid[], date, date, text, numeric, jsonb, numeric) from public, anon;
grant execute on function public.facturer_abonnements(uuid[], date, date, text, numeric, jsonb, numeric) to authenticated;

-- Un brouillon de renouvellement supprimé : ses abonnements retrouvent leur échéance d'avant.
create or replace function public.factures_brouillon_refacture()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.statut = 'brouillon' and old.refacture is not null then
    update public.abonnements set echeance = (echeance - interval '1 year')::date
    where id = any(old.refacture) and user_id = old.user_id;
  end if;
  return old;
end;
$$;
drop trigger if exists factures_brouillon_refacture on public.factures;
create trigger factures_brouillon_refacture before delete on public.factures
  for each row execute function public.factures_brouillon_refacture();
