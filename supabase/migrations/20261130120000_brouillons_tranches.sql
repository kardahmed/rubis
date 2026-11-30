-- Brouillons de facture et facturation d'un devis en tranches.

-- Une facture commence en brouillon : pas de numéro, tout se modifie. Elle prend son numéro à la validation.
alter table public.factures alter column numero drop not null;
alter table public.factures
  add column statut text not null default 'validee' check (statut in ('brouillon', 'validee')),
  -- Tranche d'un devis facturé en plusieurs fois : son rang et le nombre de tranches.
  add column tranche integer,
  add column tranches integer,
  add constraint factures_numero_selon_statut check (
    (statut = 'brouillon' and numero is null) or (statut = 'validee' and numero is not null)
  ),
  add constraint factures_rang_de_tranche check (
    (tranche is null and tranches is null) or (tranches between 1 and 12 and tranche between 1 and tranches)
  );

-- Enregistre un brouillon de facture : création, ou mise à jour tant qu'il n'est pas validé.
create function public.enregistrer_facture(p_id uuid, p_facture jsonb, p_lignes jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_statut text;
begin
  if jsonb_array_length(coalesce(p_lignes, '[]'::jsonb)) = 0 then
    raise exception 'Une facture a au moins une ligne';
  end if;

  if v_id is null then
    insert into public.factures (statut, client_id, date, echeance, objet, mention_tva)
    values (
      'brouillon',
      (p_facture ->> 'client_id')::uuid,
      (p_facture ->> 'date')::date,
      (p_facture ->> 'echeance')::date,
      coalesce(p_facture ->> 'objet', ''),
      coalesce(p_facture ->> 'mention_tva', '')
    )
    returning id into v_id;
  else
    select statut into v_statut from public.factures where id = v_id for update;
    if v_statut is null then
      raise exception 'Facture introuvable';
    end if;
    if v_statut <> 'brouillon' then
      raise exception 'Cette facture est validée, elle ne se modifie plus';
    end if;
    update public.factures set
      client_id = (p_facture ->> 'client_id')::uuid,
      date = (p_facture ->> 'date')::date,
      echeance = (p_facture ->> 'echeance')::date,
      objet = coalesce(p_facture ->> 'objet', '')
    where id = v_id;
    delete from public.facture_lignes where facture_id = v_id;
  end if;

  insert into public.facture_lignes
    (facture_id, service_id, designation, description, quantite, unite, prix_unitaire, remise_type, remise_valeur, brut, remise, net, position)
  select v_id, x.service_id, x.designation, coalesce(x.description, ''), x.quantite, coalesce(x.unite, ''), x.prix_unitaire,
         x.remise_type, coalesce(x.remise_valeur, 0), x.brut, x.remise, x.net, x.position
  from jsonb_to_recordset(p_lignes) as x(
    service_id uuid, designation text, description text, quantite numeric, unite text, prix_unitaire integer,
    remise_type text, remise_valeur numeric, brut integer, remise integer, net integer, position integer
  );

  return v_id;
end;
$$;

-- Valide un brouillon : il prend le prochain numéro de la série et ne se modifie plus.
create function public.valider_facture(p_id uuid)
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
  select coalesce(sum(net), 0) into v_total from public.facture_lignes where facture_id = p_id;
  if v_total <= 0 then
    raise exception 'Le total de la facture doit dépasser 0 DA';
  end if;

  v_numero := public.prendre_numero('facture');
  update public.factures set statut = 'validee', numero = v_numero where id = p_id;
  return v_numero;
end;
$$;

-- Renumérote les factures d'un devis : tranche 1 sur n, 2 sur n… dans l'ordre de création.
create function public.numeroter_tranches(p_devis uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.factures f set tranche = r.rang, tranches = r.nombre
  from (
    select x.id,
           (row_number() over (order by x.created_at, x.tranche nulls last, x.id))::integer as rang,
           (count(*) over ())::integer as nombre
    from public.factures x where x.devis_id = p_devis
  ) r
  where f.id = r.id and (f.tranche is distinct from r.rang or f.tranches is distinct from r.nombre);
$$;

-- Facture un devis accepté : un brouillon par tranche, tous créés d'un coup, pour ce qui reste à facturer.
-- p_factures : [{ date, echeance, objet, mention_tva, lignes: [...] }], dans l'ordre des tranches.
create function public.facturer_devis(p_id uuid, p_factures jsonb)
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
  select count(*) into v_rang from public.factures where devis_id = p_id;
  if v_nombre < 1 or v_rang + v_nombre > 12 then
    raise exception 'Un devis se facture en 12 tranches au plus';
  end if;

  select coalesce(sum(l.net), 0) into v_deja
  from public.facture_lignes l join public.factures f on f.id = l.facture_id where f.devis_id = p_id;
  select coalesce(sum(net), 0) - v_deja into v_reste from public.devis_lignes where devis_id = p_id;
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

-- Supprime un brouillon. S'il venait d'un devis, les tranches restantes sont renumérotées.
create function public.supprimer_brouillon(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_statut text;
  v_devis uuid;
begin
  select statut, devis_id into v_statut, v_devis from public.factures where id = p_id for update;
  if v_statut is null then
    raise exception 'Facture introuvable';
  end if;
  if v_statut <> 'brouillon' then
    raise exception 'Une facture validée ne se supprime pas';
  end if;
  delete from public.factures where id = p_id;
  if v_devis is not null then
    perform public.numeroter_tranches(v_devis);
  end if;
end;
$$;

-- Un paiement ne s'enregistre que sur une facture validée.
create function public.paiement_sur_facture_validee()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (select 1 from public.factures f where f.id = new.facture_id and f.statut <> 'validee') then
    raise exception 'Un brouillon ne reçoit pas de paiement';
  end if;
  return new;
end;
$$;

create trigger paiements_facture_validee
  before insert on public.paiements
  for each row execute function public.paiement_sur_facture_validee();

revoke execute on function
  public.enregistrer_facture(uuid, jsonb, jsonb),
  public.valider_facture(uuid),
  public.numeroter_tranches(uuid),
  public.facturer_devis(uuid, jsonb),
  public.supprimer_brouillon(uuid),
  public.paiement_sur_facture_validee()
from public, anon;

grant execute on function
  public.enregistrer_facture(uuid, jsonb, jsonb),
  public.valider_facture(uuid),
  public.numeroter_tranches(uuid),
  public.facturer_devis(uuid, jsonb),
  public.supprimer_brouillon(uuid)
to authenticated;

-- Les factures indiquent leur état (brouillon ou validée) et leur tranche.
create or replace view public.factures_vue with (security_invoker = true) as
select
  f.id, f.user_id, f.numero, f.client_id, f.devis_id, f.date, f.echeance, f.objet, f.mention_tva, f.created_at,
  c.nom as client_nom,
  d.numero as devis_numero,
  t.total,
  p.paye,
  p.timbre,
  (t.total - p.paye) as reste,
  f.abonnement_id,
  f.statut,
  f.tranche,
  f.tranches
from public.factures f
join public.clients c on c.id = f.client_id
left join public.devis d on d.id = f.devis_id
cross join lateral (
  select coalesce(sum(l.net), 0)::integer as total from public.facture_lignes l where l.facture_id = f.id
) t
cross join lateral (
  select coalesce(sum(x.montant), 0)::integer as paye, coalesce(sum(x.timbre), 0)::integer as timbre
  from public.paiements x where x.facture_id = f.id
) p;

-- Les devis comptent leurs factures : combien, combien de validées, le montant validé et le montant facturé (brouillons compris).
create or replace view public.devis_vue with (security_invoker = true) as
select
  d.*,
  c.nom as client_nom,
  coalesce((select sum(l.net) from public.devis_lignes l where l.devis_id = d.id), 0)::integer as total,
  coalesce((select sum(a.prix_an) from public.devis_annuels a where a.devis_id = d.id), 0)::integer as total_annuel,
  (select f.id from public.factures f where f.devis_id = d.id order by f.created_at, f.tranche limit 1) as facture_id,
  (select f.numero from public.factures f where f.devis_id = d.id order by f.created_at, f.tranche limit 1) as facture_numero,
  (select l.designation from public.devis_lignes l where l.devis_id = d.id order by l.position limit 1) as objet,
  (select count(*) from public.factures f where f.devis_id = d.id)::integer as nb_factures,
  (select count(*) from public.factures f where f.devis_id = d.id and f.statut = 'validee')::integer as nb_validees,
  coalesce((
    select sum(l.net) from public.facture_lignes l join public.factures f on f.id = l.facture_id
    where f.devis_id = d.id and f.statut = 'validee'
  ), 0)::integer as montant_valide,
  coalesce((
    select sum(l.net) from public.facture_lignes l join public.factures f on f.id = l.facture_id
    where f.devis_id = d.id
  ), 0)::integer as montant_facture
from public.devis d
join public.clients c on c.id = d.client_id;
