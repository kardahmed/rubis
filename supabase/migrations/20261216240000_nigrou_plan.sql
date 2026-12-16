-- Nigrou analyste, lot 4 (maquette validée par Ahmad le 16/12/2026) : le plan d'un client.
-- Un conseil de Nigrou que l'on met au plan y reste, avec sa date. « Pas maintenant » l'écarte : Nigrou ne le repropose
-- pas tout de suite. Quand il est fait, sa date sert à comparer l'avant et l'après (onglet Tests, lot suivant).
create table if not exists public.nigrou_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Le périmètre de l'analyse d'où vient le conseil, et son client quand Rubis le reconnaît : le plan est celui du client.
  cle text not null check (char_length(cle) between 3 and 160),
  client_id uuid references public.clients (id) on delete set null,
  budget_id uuid references public.budgets (id) on delete set null,
  analyse_id uuid references public.nigrou_analyses (id) on delete set null,
  -- La place du conseil dans son analyse (0 pour le premier) : une seule décision par conseil.
  rang smallint not null default 0 check (rang between 0 and 20),
  campagnes text[] not null default '{}',
  titre text not null check (char_length(titre) between 1 and 400),
  pourquoi text not null default '' check (char_length(pourquoi) <= 1500),
  genre text not null check (genre in ('regle', 'indicateur', 'test', 'client', 'creatifs', 'meta', 'resultats')),
  -- plan : à faire ; fait : fait le « fait_le » ; ecarte : « Pas maintenant ».
  etat text not null default 'plan' check (etat in ('plan', 'fait', 'ecarte')),
  cree_le timestamptz not null default now(),
  fait_le date,
  check (etat <> 'fait' or fait_le is not null)
);
create unique index if not exists nigrou_plan_conseil on public.nigrou_plan (analyse_id, rang);
create index if not exists nigrou_plan_client on public.nigrou_plan (user_id, client_id, cree_le desc);
create index if not exists nigrou_plan_cle on public.nigrou_plan (user_id, cle, cree_le desc);
alter table public.nigrou_plan enable row level security;
drop policy if exists "proprietaire" on public.nigrou_plan;
create policy "proprietaire" on public.nigrou_plan for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.nigrou_plan;
create policy "sauf_clients" on public.nigrou_plan as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.nigrou_plan from anon, authenticated;
grant select, insert, update, delete on table public.nigrou_plan to authenticated;
grant all on table public.nigrou_plan to service_role;
