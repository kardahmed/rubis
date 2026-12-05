-- Projets (décisions du 05/12/2026) : chaque entrée et chaque sortie peut aller à un projet.
-- L'agence est le premier projet ; il crée les autres. Le projet se choisit sur la facture (ses paiements suivent)
-- et sur les sorties (dépense, pub, abonnement payé). Une facture ou une sortie sans projet va à l'agence.

create table if not exists public.projets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 80),
  -- Le premier projet, proposé d'office : un seul par personne.
  agence boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists projets_une_agence on public.projets (user_id) where agence;

alter table public.projets enable row level security;
drop policy if exists "proprietaire" on public.projets;
create policy "proprietaire" on public.projets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.projets;
create policy "sauf_clients" on public.projets as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.projets from anon, authenticated;
grant select, insert, update, delete on table public.projets to authenticated;

alter table public.factures add column if not exists projet_id uuid references public.projets (id) on delete set null;
alter table public.mouvements add column if not exists projet_id uuid references public.projets (id) on delete set null;
-- Seules les sorties vont à un projet : les versements, retraits, achats de devises et « Pour toi » n'en ont pas.
alter table public.mouvements drop constraint if exists mouvements_projet_sorties;
alter table public.mouvements add constraint mouvements_projet_sorties check (projet_id is null or genre in ('depense', 'pub', 'frais'));

-- Une facture ou une sortie ne vise qu'un projet de la même personne.
create or replace function public.projets_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.projet_id is not null and not exists (select 1 from public.projets p where p.id = new.projet_id and p.user_id = new.user_id) then
    raise exception 'projet introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists factures_projet on public.factures;
create trigger factures_projet before insert or update of projet_id on public.factures
  for each row execute function public.projets_verifier();
drop trigger if exists mouvements_projet on public.mouvements;
create trigger mouvements_projet before insert or update of projet_id on public.mouvements
  for each row execute function public.projets_verifier();

-- Le projet « Agence » : créé la première fois qu'on en a besoin, puis toujours le même.
create or replace function public.projets_agence()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.projets where user_id = (select auth.uid()) and agence;
  if v_id is null then
    insert into public.projets (nom, agence) values ('Agence', true) on conflict do nothing returning id into v_id;
    if v_id is null then
      select id into v_id from public.projets where user_id = (select auth.uid()) and agence;
    end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.projets_agence() from public, anon;
grant execute on function public.projets_agence() to authenticated;

-- La vue des factures reprend le projet, en dernière colonne.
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
  a.avoir,
  coalesce(f.mode_paiement, c.mode_paiement) as mode_paiement,
  f.projet_id
from public.factures f
join public.clients c on c.id = f.client_id
left join public.devis d on d.id = f.devis_id
cross join lateral (
  select coalesce(sum(l.net), 0)::integer as total from public.facture_lignes l where l.facture_id = f.id
) t
cross join lateral (
  select coalesce(sum(x.montant), 0)::integer as paye, coalesce(sum(x.timbre), 0)::integer as timbre
  from public.paiements x where x.facture_id = f.id and x.cheque_statut is distinct from 'rejete'
) p
cross join lateral (
  select coalesce(sum(v.montant), 0)::integer as avoir from public.avoirs v where v.facture_id = f.id
) a;
