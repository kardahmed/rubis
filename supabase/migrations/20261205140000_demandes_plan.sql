-- Lot 6.4 : les demandes d'une agence partenaire sur un plan média accepté (modification, pause ou arrêt avec justificatif),
-- et l'historique détaillé du plan. C'est toujours moi qui décide ; rien ne change avant ma réponse.
-- L'historique ne se modifie ni ne s'efface. L'agence y voit tout, sauf les lignes qui me concernent seul.

create table if not exists public.demandes_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  budget_id uuid not null references public.budgets (id) on delete cascade,
  etat text not null default 'envoyee' check (etat in ('envoyee', 'acceptee', 'refusee')),
  -- Les changements demandés : [{ campagne_id, quoi (budget, zone, lien, creatif, pause, arret), avant, apres }].
  changements jsonb not null check (jsonb_typeof(changements) = 'array'),
  -- Obligatoire pour une pause ou un arrêt.
  justificatif text not null default '',
  message text not null default '',
  -- Mon refus : son motif.
  motif text not null default '',
  repondu_le timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists demandes_plan_budget on public.demandes_plan (budget_id, created_at);

create table if not exists public.historique_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  budget_id uuid not null references public.budgets (id) on delete cascade,
  qui text not null check (qui in ('ahmad', 'agence')),
  quoi text not null check (quoi <> ''),
  avant text,
  apres text,
  note text not null default '',
  -- Une ligne que je suis seul à voir : compte pub, coût, vrai budget.
  prive boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists historique_plan_budget on public.historique_plan (budget_id, created_at);

alter table public.demandes_plan enable row level security;
alter table public.historique_plan enable row level security;
drop policy if exists "proprietaire" on public.demandes_plan;
create policy "proprietaire" on public.demandes_plan for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.demandes_plan;
create policy "sauf_clients" on public.demandes_plan as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
-- L'historique : on le lit et on y ajoute, jamais on ne le modifie ni ne l'efface.
drop policy if exists "lire" on public.historique_plan;
create policy "lire" on public.historique_plan for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "ajouter" on public.historique_plan;
create policy "ajouter" on public.historique_plan for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.historique_plan;
create policy "sauf_clients" on public.historique_plan as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.demandes_plan, public.historique_plan from anon, authenticated;
grant select, insert, update on table public.demandes_plan to authenticated;
grant select, insert on table public.historique_plan to authenticated;

-- L'agence envoie une demande sur le plan d'un bon de commande de son client. Une seule demande attend à la fois.
create or replace function public.espace_agence_demander_modif(p_budget uuid, p_changements jsonb, p_justificatif text, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget record;
begin
  select b.id, b.user_id, b.etat into v_budget
  from public.budgets b
  where b.id = p_budget and b.client_id = public.espace_client_agence(b.client_id);
  if not found then
    raise exception 'Ce bon de commande est introuvable';
  end if;
  if v_budget.etat <> 'ouvert' then
    raise exception 'Ce bon de commande n’est pas ouvert';
  end if;
  if not exists (select 1 from public.campagnes k where k.budget_id = p_budget) then
    raise exception 'Ce plan n’a pas encore de campagne';
  end if;
  if exists (select 1 from public.demandes_plan d where d.budget_id = p_budget and d.etat = 'envoyee') then
    raise exception 'Une demande attend déjà la réponse';
  end if;
  if p_changements is null or jsonb_typeof(p_changements) <> 'array' or jsonb_array_length(p_changements) not between 1 and 20 or pg_column_size(p_changements) > 40000 then
    raise exception 'Cette demande ne peut pas être lue';
  end if;
  insert into public.demandes_plan (user_id, budget_id, changements, justificatif, message)
  values (v_budget.user_id, p_budget, p_changements, left(coalesce(p_justificatif, ''), 600), left(coalesce(p_message, ''), 600));
end;
$$;

-- Ce que l'agence lit de l'historique d'un plan : les lignes qu'elle peut voir, et ses demandes avec leur réponse.
create or replace function public.espace_agence_historique(p_budget uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'lignes', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'qui', h.qui, 'quoi', h.quoi, 'avant', h.avant, 'apres', h.apres, 'note', h.note, 'le', h.created_at) order by h.created_at)
      from public.historique_plan h where h.budget_id = b.id and not h.prive
    ), '[]'::jsonb),
    'demandes', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'etat', d.etat, 'changements', d.changements, 'justificatif', d.justificatif, 'message', d.message, 'motif', d.motif, 'repondu_le', d.repondu_le, 'le', d.created_at) order by d.created_at)
      from public.demandes_plan d where d.budget_id = b.id
    ), '[]'::jsonb)
  )
  from public.budgets b
  where b.id = p_budget and b.client_id = public.espace_client_agence(b.client_id);
$$;

revoke execute on function public.espace_agence_demander_modif(uuid, jsonb, text, text) from public, anon;
revoke execute on function public.espace_agence_historique(uuid) from public, anon;
grant execute on function public.espace_agence_demander_modif(uuid, jsonb, text, text) to authenticated;
grant execute on function public.espace_agence_historique(uuid) to authenticated;
