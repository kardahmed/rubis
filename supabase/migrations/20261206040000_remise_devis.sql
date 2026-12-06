-- Remise sur le total d'un devis (demandée le 06/12/2026) : les prix des prestations ne bougent pas,
-- la remise s'écrit à la fin (sous-total, remise, total), en % ou en DA, pour montrer la valeur du service.

-- 1. La remise du devis.
alter table public.devis add column if not exists remise_type text;
alter table public.devis add column if not exists remise_valeur numeric(12, 2) not null default 0;
alter table public.devis drop constraint if exists devis_remise_check;
alter table public.devis add constraint devis_remise_check check (
  remise_valeur >= 0
  and (remise_type is null or remise_type in ('pct', 'da'))
  and (remise_type is distinct from 'pct' or remise_valeur <= 100)
);

-- 2. La vue des devis : « total » devient le total après la remise (tout ce qui le lit suit : listes, factures, espace du client).
--    Mêmes colonnes dans le même ordre, puis le sous-total, le montant de la remise et ses réglages.
create or replace view public.devis_vue with (security_invoker = true) as
select
  d.id, d.user_id, d.numero, d.client_id, d.date, d.valable_jusqu, d.statut, d.acompte_pct, d.premiere_echeance,
  d.mention_tva, d.envoye_le, d.repondu_le, d.created_at,
  c.nom as client_nom,
  (s.nets - r.montant) as total,
  coalesce((select sum(a.prix_an) from public.devis_annuels a where a.devis_id = d.id), 0)::integer as total_annuel,
  (select f.id from public.factures f where f.devis_id = d.id order by f.created_at, f.tranche limit 1) as facture_id,
  (select f.numero from public.factures f where f.devis_id = d.id order by f.created_at, f.tranche limit 1) as facture_numero,
  (select l.designation from public.devis_lignes l where l.devis_id = d.id order by l.position limit 1) as objet,
  (select count(*) from public.factures f where f.devis_id = d.id)::integer as nb_factures,
  (select count(*) from public.factures f where f.devis_id = d.id and f.statut = 'validee')::integer as nb_validees,
  coalesce((select sum(l.net) from public.facture_lignes l join public.factures f on f.id = l.facture_id
            where f.devis_id = d.id and f.statut = 'validee'), 0)::integer as montant_valide,
  coalesce((select sum(l.net) from public.facture_lignes l join public.factures f on f.id = l.facture_id
            where f.devis_id = d.id), 0)::integer as montant_facture,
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

-- 3. Le contenu envoyé au client garde la remise ; les versions déjà figées reçoivent « aucune remise ».
create or replace function public.contenu_devis(p_devis uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'numero', d.numero, 'date', d.date, 'valable_jusqu', d.valable_jusqu,
    'acompte_pct', d.acompte_pct, 'premiere_echeance', d.premiere_echeance, 'mention_tva', d.mention_tva,
    'total', v.total, 'total_annuel', v.total_annuel,
    'sous_total', v.sous_total, 'remise_globale', v.remise_globale, 'remise_type', d.remise_type, 'remise_valeur', d.remise_valeur,
    'client_id', d.client_id, 'client_nom', v.client_nom,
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
    'plan', d.plan
  )
  from public.devis d
  join public.devis_vue v on v.id = d.id
  where d.id = p_devis;
$$;

update public.devis_versions
set contenu = contenu || jsonb_build_object(
  'sous_total', coalesce((contenu ->> 'total')::integer, 0), 'remise_globale', 0, 'remise_type', null, 'remise_valeur', 0
)
where not (contenu ? 'remise_valeur');

-- 4. L'espace du client : la remise aussi quand rien n'est encore figé.
create or replace function public.espace_devis()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', d.id, 'statut', d.statut, 'envoye_le', d.envoye_le, 'repondu_le', d.repondu_le,
      'version', (select max(v.numero) from public.devis_versions v where v.devis_id = d.id)
    )
    || coalesce(
      (select v.contenu - 'client_id' - 'client_nom' from public.devis_versions v where v.devis_id = d.id order by v.numero desc limit 1),
      jsonb_build_object(
        'numero', d.numero, 'date', d.date, 'valable_jusqu', d.valable_jusqu,
        'acompte_pct', d.acompte_pct, 'premiere_echeance', d.premiere_echeance, 'mention_tva', d.mention_tva,
        'total', d.total, 'total_annuel', d.total_annuel,
        'sous_total', d.sous_total, 'remise_globale', d.remise_globale, 'remise_type', d.remise_type, 'remise_valeur', d.remise_valeur,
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
      )
    )
  order by d.date desc, d.created_at desc), '[]'::jsonb)
  from public.devis_vue d
  join public.espaces e on e.client_id = d.client_id
  where e.user_id = (select auth.uid()) and d.statut in ('envoye', 'negociation', 'accepte', 'refuse');
$$;

-- 5. L'historique note le total après remise à l'accord et au refus.
create or replace function public.devis_historique_auto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.devis_historique (user_id, devis_id, quand, type)
    values (new.user_id, new.id, new.created_at, 'cree');
  elsif new.statut is distinct from old.statut and new.statut in ('accepte', 'refuse') then
    insert into public.devis_historique (user_id, devis_id, type, version, details)
    values (
      new.user_id, new.id, new.statut,
      (select max(v.numero) from public.devis_versions v where v.devis_id = new.id),
      jsonb_build_object('total', (select v.total from public.devis_vue v where v.id = new.id))
    );
  end if;
  return null;
end;
$$;

-- 6. Facturer un devis : ce qui reste à facturer part du total après la remise.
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
  select count(*) into v_rang from public.factures where devis_id = p_id;
  if v_nombre < 1 or v_rang + v_nombre > 12 then
    raise exception 'Un devis se facture en 12 tranches au plus';
  end if;

  select coalesce(sum(l.net), 0) into v_deja
  from public.facture_lignes l join public.factures f on f.id = l.facture_id where f.devis_id = p_id;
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
