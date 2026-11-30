-- Avoirs : annuler tout ou partie d'une facture validée.
-- Un avoir a sa propre série de numéros (AV 2026-001…). Une fois créé, il ne se modifie plus et ne se supprime plus.
-- Il réduit ce que le client doit sur la facture : son montant ne dépasse jamais ce qui reste à payer.

alter table public.profil
  add column prefixe_avoir text not null default 'AV 2026-',
  add column prochain_avoir integer not null default 1 check (prochain_avoir >= 1);
update public.profil set prefixe_avoir = 'AV ' || to_char(current_date, 'YYYY') || '-';

-- La série « avoir » s'ajoute aux séries devis et facture.
create or replace function public.prendre_numero(p_serie text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_prefixe text;
  v_numero integer;
begin
  insert into public.profil (user_id) values ((select auth.uid())) on conflict (user_id) do nothing;
  if p_serie = 'devis' then
    update public.profil set prochain_devis = prochain_devis + 1
      where user_id = (select auth.uid())
      returning prefixe_devis, prochain_devis - 1 into v_prefixe, v_numero;
  elsif p_serie = 'facture' then
    update public.profil set prochain_facture = prochain_facture + 1
      where user_id = (select auth.uid())
      returning prefixe_facture, prochain_facture - 1 into v_prefixe, v_numero;
  elsif p_serie = 'avoir' then
    update public.profil set prochain_avoir = prochain_avoir + 1
      where user_id = (select auth.uid())
      returning prefixe_avoir, prochain_avoir - 1 into v_prefixe, v_numero;
  else
    raise exception 'Série inconnue : %', p_serie;
  end if;
  if v_numero is null then
    raise exception 'Personne n’est connecté';
  end if;
  return v_prefixe || lpad(v_numero::text, 3, '0');
end;
$$;

create table public.avoirs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  facture_id uuid not null references public.factures (id) on delete restrict,
  numero text not null,
  date date not null,
  montant integer not null check (montant > 0),
  motif text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, numero)
);
create index avoirs_facture on public.avoirs (facture_id);

alter table public.avoirs enable row level security;
create policy "lecture" on public.avoirs for select to authenticated using (user_id = (select auth.uid()));
create policy "creation" on public.avoirs for insert to authenticated with check (user_id = (select auth.uid()));

-- Ni modification ni suppression : seule la création passe, contrôlée par le déclencheur ci-dessous.
revoke all on table public.avoirs from anon, authenticated;
grant select, insert on table public.avoirs to authenticated;

-- Chaque avoir créé est contrôlé ici, même inséré directement : facture validée, montant entre 0 et le reste à payer.
-- Il prend toujours le prochain numéro de la série, quel que soit le numéro fourni.
create function public.controler_avoir()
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
  select coalesce(sum(montant), 0) into v_paye from public.paiements where facture_id = new.facture_id;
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

create trigger avoirs_controle
  before insert on public.avoirs
  for each row execute function public.controler_avoir();

-- Crée un avoir sur une facture validée ; le contrôle et le numéro viennent du déclencheur.
create function public.creer_avoir(p_facture uuid, p_date date, p_montant integer, p_motif text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  insert into public.avoirs (facture_id, numero, date, montant, motif)
  values (p_facture, '', p_date, p_montant, coalesce(p_motif, ''))
  returning id;
$$;

revoke execute on function public.creer_avoir(uuid, date, integer, text), public.controler_avoir() from public, anon;
grant execute on function public.creer_avoir(uuid, date, integer, text) to authenticated;

-- Les factures portent le total de leurs avoirs ; le reste à payer en tient compte.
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
  from public.paiements x where x.facture_id = f.id
) p
cross join lateral (
  select coalesce(sum(v.montant), 0)::integer as avoir from public.avoirs v where v.facture_id = f.id
) a;
