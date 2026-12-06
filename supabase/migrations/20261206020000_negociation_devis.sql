-- Négociation d'un devis (maquette validée le 06/12/2026) : un état « En négociation », une version figée
-- à chaque envoi (avec son PDF) et un historique qui ne s'efface jamais. Le client ne voit que la dernière version envoyée.

-- 1. Le nouvel état : il dure jusqu'à l'accord ou au refus, même sur plusieurs allers-retours.
do $$
declare
  r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.devis'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%statut%'
  loop
    execute format('alter table public.devis drop constraint %I', r.conname);
  end loop;
end
$$;
alter table public.devis add constraint devis_statut_check
  check (statut in ('brouillon', 'envoye', 'negociation', 'accepte', 'refuse'));

-- 2. Le contenu d'un devis tel qu'il part chez le client : c'est lui qu'on fige à chaque envoi.
--    Jamais de coût : les paiements annuels n'y gardent que leur nom et leur prix.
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

-- 3. Les versions envoyées et l'historique : on les lit et on y ajoute, jamais on ne les modifie ni ne les efface.
create table if not exists public.devis_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  devis_id uuid not null references public.devis (id) on delete cascade,
  numero integer not null check (numero > 0),
  envoyee_le timestamptz not null default now(),
  contenu jsonb not null check (jsonb_typeof(contenu) = 'object'),
  total integer not null default 0,
  unique (devis_id, numero)
);

-- Une entrée : créé, version envoyée (avec ce qui a changé), le client négocie (sa demande), accepté, refusé.
-- `details.heure = false` : une entrée d'avant cet historique, dont on ne connaît que le jour.
create table if not exists public.devis_historique (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  devis_id uuid not null references public.devis (id) on delete cascade,
  quand timestamptz not null default now(),
  type text not null check (type in ('cree', 'envoye', 'negociation', 'accepte', 'refuse')),
  version integer,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 20000)
);
create index if not exists devis_historique_devis on public.devis_historique (devis_id, quand);

alter table public.devis_versions enable row level security;
alter table public.devis_historique enable row level security;
drop policy if exists "lire" on public.devis_versions;
create policy "lire" on public.devis_versions for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "ajouter" on public.devis_versions;
create policy "ajouter" on public.devis_versions for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.devis_versions;
create policy "sauf_clients" on public.devis_versions as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
drop policy if exists "lire" on public.devis_historique;
create policy "lire" on public.devis_historique for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "ajouter" on public.devis_historique;
create policy "ajouter" on public.devis_historique for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.devis_historique;
create policy "sauf_clients" on public.devis_historique as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.devis_versions, public.devis_historique from anon, authenticated;
grant select, insert on table public.devis_versions, public.devis_historique to authenticated;

-- 4. Le devis est-il tel que sa dernière version envoyée ? Vrai aussi quand rien n'est encore parti.
create or replace function public.devis_a_jour(p_devis uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((
    select (v.contenu - 'client_nom' - 'numero') = (public.contenu_devis(p_devis) - 'client_nom' - 'numero')
    from public.devis_versions v
    where v.devis_id = p_devis
    order by v.numero desc
    limit 1
  ), true);
$$;

-- 5. L'historique se remplit seul à la création, à l'accord et au refus (dans Rubis ou depuis l'espace du client).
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
      jsonb_build_object('total', (select coalesce(sum(l.net), 0) from public.devis_lignes l where l.devis_id = new.id))
    );
  end if;
  return null;
end;
$$;
revoke execute on function public.devis_historique_auto() from public, anon, authenticated;
drop trigger if exists devis_historique_cree on public.devis;
create trigger devis_historique_cree after insert on public.devis
  for each row execute function public.devis_historique_auto();
drop trigger if exists devis_historique_reponse on public.devis;
create trigger devis_historique_reponse after update of statut on public.devis
  for each row execute function public.devis_historique_auto();

-- 6. « Marquer comme envoyé » : fige une nouvelle version et note ce qui a changé depuis la précédente
--    (comparé par l'application). Un brouillon devient « Envoyé » ; un devis en négociation le reste.
create or replace function public.envoyer_version_devis(p_devis uuid, p_changements jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_numero integer;
  v_contenu jsonb;
  v_jour date := (now() at time zone 'Africa/Algiers')::date;
begin
  select * into v_devis from public.devis where id = p_devis for update;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut not in ('brouillon', 'envoye', 'negociation') then
    raise exception 'Ce devis est déjà accepté ou refusé';
  end if;
  if p_changements is null or jsonb_typeof(p_changements) <> 'array' or pg_column_size(p_changements) > 15000 then
    raise exception 'Les changements sont illisibles';
  end if;
  select coalesce(max(numero), 0) + 1 into v_numero from public.devis_versions where devis_id = p_devis;
  if v_numero > 1 and public.devis_a_jour(p_devis) then
    raise exception 'Rien n’a changé depuis la version %', v_numero - 1;
  end if;

  v_contenu := public.contenu_devis(p_devis);
  insert into public.devis_versions (user_id, devis_id, numero, contenu, total)
  values (v_devis.user_id, p_devis, v_numero, v_contenu, coalesce((v_contenu ->> 'total')::integer, 0));
  insert into public.devis_historique (user_id, devis_id, type, version, details)
  values (v_devis.user_id, p_devis, 'envoye', v_numero,
    jsonb_build_object('total', coalesce((v_contenu ->> 'total')::integer, 0), 'changements', case when v_numero = 1 then '[]'::jsonb else p_changements end));
  update public.devis
    set statut = case when statut = 'brouillon' then 'envoye' else statut end,
        envoye_le = coalesce(envoye_le, v_jour)
    where id = p_devis;
  return v_numero;
end;
$$;

-- 7. « Le client négocie » : sa demande entre dans l'historique et le devis passe « En négociation ».
--    Notée aujourd'hui, elle garde l'heure ; notée pour un autre jour, seulement ce jour-là.
create or replace function public.noter_negociation_devis(p_devis uuid, p_jour date, p_demande text, p_montant integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_jour date := (now() at time zone 'Africa/Algiers')::date;
begin
  select * into v_devis from public.devis where id = p_devis for update;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut not in ('envoye', 'negociation') then
    raise exception 'Seul un devis envoyé peut être négocié';
  end if;
  if coalesce(btrim(p_demande), '') = '' then
    raise exception 'Écris ce que le client demande';
  end if;
  if char_length(p_demande) > 1000 then
    raise exception 'La demande est trop longue';
  end if;
  if p_montant is not null and p_montant < 0 then
    raise exception 'Le montant proposé ne peut pas être négatif';
  end if;
  if p_jour is null or p_jour > v_jour then
    raise exception 'Choisis la date d’aujourd’hui ou d’un jour passé';
  end if;

  -- Un autre jour : l'entrée se range après les précédentes et garde le jour choisi pour l'affichage.
  insert into public.devis_historique (user_id, devis_id, quand, type, version, details)
  values (
    v_devis.user_id, p_devis,
    case when p_jour = v_jour then now() else greatest(
      coalesce((select max(h.quand) from public.devis_historique h where h.devis_id = p_devis), v_devis.created_at) + interval '1 second',
      p_jour::timestamp at time zone 'Africa/Algiers'
    ) end,
    'negociation',
    (select max(v.numero) from public.devis_versions v where v.devis_id = p_devis),
    jsonb_strip_nulls(jsonb_build_object(
      'demande', btrim(p_demande),
      'montant', p_montant,
      'heure', case when p_jour = v_jour then null else false end,
      'jour', case when p_jour = v_jour then null else p_jour end
    ))
  );
  update public.devis set statut = 'negociation' where id = p_devis;
end;
$$;

-- 8. Accepter : un devis envoyé ou en négociation, et seulement tel qu'il a été envoyé au client.
create or replace function public.accepter_devis(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_abonnement uuid;
begin
  select * into v_devis from public.devis where id = p_id;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut = 'accepte' then
    return;
  end if;
  if v_devis.statut = 'refuse' then
    raise exception 'Ce devis a été refusé';
  end if;
  if not public.devis_a_jour(p_id) then
    raise exception 'La nouvelle version n’est pas encore envoyée au client';
  end if;

  update public.devis set statut = 'accepte', repondu_le = current_date, envoye_le = coalesce(envoye_le, current_date)
  where id = p_id;

  if exists (select 1 from public.devis_annuels where devis_id = p_id)
     and not exists (select 1 from public.abonnements where devis_id = p_id) then
    insert into public.abonnements (client_id, devis_id, echeance)
    values (v_devis.client_id, p_id, coalesce(v_devis.premiere_echeance, (v_devis.date + interval '1 year')::date))
    returning id into v_abonnement;

    insert into public.abonnement_elements (abonnement_id, nom, prix_an, cout_an, position)
    select v_abonnement, nom, prix_an, cout_an, position from public.devis_annuels where devis_id = p_id;
  end if;
end;
$$;

-- 9. L'espace du client : la dernière version envoyée de chaque devis (jamais ce que je prépare), et l'accord
--    possible sur un devis envoyé ou en négociation, tant qu'aucune nouvelle version n'est en préparation.
create or replace function public.espace_devis()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('id', d.id, 'statut', d.statut, 'envoye_le', d.envoye_le, 'repondu_le', d.repondu_le)
    || coalesce(
      (select v.contenu - 'client_id' - 'client_nom' from public.devis_versions v where v.devis_id = d.id order by v.numero desc limit 1),
      jsonb_build_object(
        'numero', d.numero, 'date', d.date, 'valable_jusqu', d.valable_jusqu,
        'acompte_pct', d.acompte_pct, 'premiere_echeance', d.premiere_echeance, 'mention_tva', d.mention_tva,
        'total', d.total, 'total_annuel', d.total_annuel,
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

create or replace function public.espace_accepter_devis(p_devis uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_abonnement uuid;
  v_jour date := (now() at time zone 'Africa/Algiers')::date;
begin
  select d.* into v_devis
    from public.devis d join public.espaces e on e.client_id = d.client_id
    where d.id = p_devis and e.user_id = (select auth.uid())
    for update of d;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut = 'accepte' then
    return;
  end if;
  if v_devis.statut not in ('envoye', 'negociation') then
    raise exception 'Ce devis n’attend pas votre accord';
  end if;
  if v_devis.valable_jusqu is not null and v_devis.valable_jusqu < v_jour then
    raise exception 'Cette offre a expiré';
  end if;
  if not public.devis_a_jour(p_devis) then
    raise exception 'Une nouvelle version de ce devis est en préparation : vous pourrez l’accepter dès qu’elle vous sera envoyée';
  end if;

  update public.devis set statut = 'accepte', repondu_le = v_jour where id = p_devis;

  if exists (select 1 from public.devis_annuels where devis_id = p_devis)
     and not exists (select 1 from public.abonnements where devis_id = p_devis) then
    insert into public.abonnements (user_id, client_id, devis_id, echeance)
    values (v_devis.user_id, v_devis.client_id, p_devis, coalesce(v_devis.premiere_echeance, (v_devis.date + interval '1 year')::date))
    returning id into v_abonnement;

    insert into public.abonnement_elements (user_id, abonnement_id, nom, prix_an, cout_an, position)
    select v_devis.user_id, v_abonnement, nom, prix_an, cout_an, position from public.devis_annuels where devis_id = p_devis;
  end if;
end;
$$;

-- 10. Les devis d'avant : leur histoire telle qu'on la connaît (le jour, sans l'heure), et leur contenu actuel
--     comme version 1 quand ils sont déjà partis.
insert into public.devis_historique (user_id, devis_id, quand, type)
select d.user_id, d.id, d.created_at, 'cree'
from public.devis d
where not exists (select 1 from public.devis_historique h where h.devis_id = d.id and h.type = 'cree');

insert into public.devis_versions (user_id, devis_id, numero, envoyee_le, contenu, total)
select d.user_id, d.id, 1,
  greatest(d.created_at + interval '1 second', coalesce(d.envoye_le, d.date)::timestamp at time zone 'Africa/Algiers'),
  c.contenu, coalesce((c.contenu ->> 'total')::integer, 0)
from public.devis d
cross join lateral (select public.contenu_devis(d.id) as contenu) c
where d.statut <> 'brouillon'
  and not exists (select 1 from public.devis_versions v where v.devis_id = d.id);

insert into public.devis_historique (user_id, devis_id, quand, type, version, details)
select d.user_id, d.id, v.envoyee_le, 'envoye', 1,
  jsonb_build_object('total', v.total, 'changements', '[]'::jsonb, 'heure', false)
from public.devis d
join public.devis_versions v on v.devis_id = d.id and v.numero = 1
where not exists (select 1 from public.devis_historique h where h.devis_id = d.id and h.type = 'envoye');

insert into public.devis_historique (user_id, devis_id, quand, type, version, details)
select d.user_id, d.id,
  greatest(v.envoyee_le + interval '1 second', coalesce(d.repondu_le, d.date)::timestamp at time zone 'Africa/Algiers'),
  d.statut, 1, jsonb_build_object('total', v.total, 'heure', false)
from public.devis d
join public.devis_versions v on v.devis_id = d.id and v.numero = 1
where d.statut in ('accepte', 'refuse')
  and not exists (select 1 from public.devis_historique h where h.devis_id = d.id and h.type in ('accepte', 'refuse'));

-- 11. Droits.
revoke execute on function
  public.contenu_devis(uuid), public.devis_a_jour(uuid), public.envoyer_version_devis(uuid, jsonb),
  public.noter_negociation_devis(uuid, date, text, integer)
  from public, anon;
grant execute on function
  public.contenu_devis(uuid), public.devis_a_jour(uuid), public.envoyer_version_devis(uuid, jsonb),
  public.noter_negociation_devis(uuid, date, text, integer)
  to authenticated;
