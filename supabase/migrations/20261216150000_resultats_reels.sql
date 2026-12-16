-- Résultats réels (ligne 8, maquettes validées le 15/12/2026) : les rendez-vous, les ventes et le chiffre d'affaires d'un
-- budget, mois par mois, saisis par moi ou par le client dans son espace. Rubis en tire le vrai coût par vente, sur le
-- budget consommé au prix convenu avec le client.
create table if not exists public.resultats_reels (
  id uuid primary key default gen_random_uuid(),
  -- Moi : le propriétaire du budget.
  user_id uuid not null references auth.users (id) on delete cascade,
  budget_id uuid not null references public.budgets (id) on delete cascade,
  -- Le premier jour du mois.
  mois date not null check (extract(day from mois) = 1),
  rendez_vous integer not null default 0 check (rendez_vous between 0 and 10000000),
  ventes integer not null default 0 check (ventes between 0 and 10000000),
  -- Le chiffre d'affaires de ces ventes, en dinars.
  chiffre_affaires bigint not null default 0 check (chiffre_affaires between 0 and 100000000000000),
  saisi_par text not null check (saisi_par in ('moi', 'client')),
  saisi_le timestamptz not null default now(),
  unique (budget_id, mois)
);

-- Je lis mes lignes ; tout s'écrit par la fonction ci-dessous, qui sait qui saisit. Aucun compte client ne lit la table :
-- son espace passe par la fonction de lecture, qui ne rend ni dollars ni coûts.
alter table public.resultats_reels enable row level security;
drop policy if exists "lecture" on public.resultats_reels;
create policy "lecture" on public.resultats_reels for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.resultats_reels;
create policy "sauf_clients" on public.resultats_reels as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.resultats_reels from anon, authenticated;
grant select on table public.resultats_reels to authenticated;
grant all on table public.resultats_reels to service_role;

-- Qui a le droit sur ce budget : moi (« moi »), le client dans son espace ou son agence (« client »). Sinon rien.
create or replace function public.resultats_qui(p_budget uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not (select public.est_client()) and b.user_id = (select auth.uid()) then 'moi'
    when (select public.est_client()) and exists (
      select 1 from public.espaces e
      where e.user_id = (select auth.uid())
        and (e.client_id = b.client_id or exists (select 1 from public.clients c where c.id = b.client_id and c.agence_id = e.client_id))
    ) then 'client'
  end
  from public.budgets b
  where b.id = p_budget and b.etat in ('ouvert', 'termine');
$$;
revoke execute on function public.resultats_qui(uuid) from public, anon, authenticated;

-- Saisir les résultats d'un mois : un mois déjà saisi se corrige.
create or replace function public.saisir_resultats(p_budget uuid, p_mois date, p_rendez_vous integer, p_ventes integer, p_chiffre bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qui text := public.resultats_qui(p_budget);
begin
  if v_qui is null then
    raise exception 'Ce bon de commande est introuvable';
  end if;
  if p_mois is null or p_mois < date '2020-01-01' or date_trunc('month', p_mois)::date > date_trunc('month', (now() at time zone 'Africa/Algiers'))::date then
    raise exception 'Ce mois ne peut pas être saisi';
  end if;
  insert into public.resultats_reels (user_id, budget_id, mois, rendez_vous, ventes, chiffre_affaires, saisi_par, saisi_le)
  select b.user_id, b.id, date_trunc('month', p_mois)::date, greatest(coalesce(p_rendez_vous, 0), 0), greatest(coalesce(p_ventes, 0), 0), greatest(coalesce(p_chiffre, 0), 0), v_qui, now()
  from public.budgets b where b.id = p_budget
  on conflict (budget_id, mois) do update
    set rendez_vous = excluded.rendez_vous, ventes = excluded.ventes, chiffre_affaires = excluded.chiffre_affaires, saisi_par = excluded.saisi_par, saisi_le = excluded.saisi_le;
end;
$$;
revoke execute on function public.saisir_resultats(uuid, date, integer, integer, bigint) from public, anon;
grant execute on function public.saisir_resultats(uuid, date, integer, integer, bigint) to authenticated;

-- Les résultats d'un budget, mois par mois : ce que Meta a dépensé et compté, le budget consommé au prix convenu
-- (comme le bilan : la part du vrai budget pub dépensée, rapportée au budget vendu, jamais plus que le budget),
-- et ce qui a été saisi. Le client ne reçoit ni les dollars ni rien de mes coûts.
create or replace function public.resultats_du_budget(p_budget uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with qui as (select public.resultats_qui(p_budget) as q),
  b as (
    select x.id, x.budget,
      case when x.part_pct is not null and x.taux is not null and x.transaction_pct is not null and x.taux > 0
        then round(round(x.budget * x.part_pct / 100) / (round(x.taux * (100 + x.transaction_pct)) / 100), 2) end as dollars
    from public.budgets x, qui where x.id = p_budget and qui.q is not null
  ),
  camp as (
    select k.id, k.user_id, k.meta_campagne_id, k.debut, public.campagne_sur_meta(k.id) as sur_meta
    from public.campagnes k join b on b.id = k.budget_id
  ),
  -- Les campagnes suivies chez Meta : la dépense de chaque jour en dollars, au taux de son jour.
  meta as (
    select date_trunc('month', j.jour)::date as mois,
      sum(case when m.devise = 'USD' then j.depense else j.depense * coalesce(p.valeur_dollar, t.valeur_dollar, 0) end) as dollars,
      sum(j.resultats) as resultats,
      j.resultat_type
    from camp c
    join public.meta_jours j on j.user_id = c.user_id and j.campagne_id = c.meta_campagne_id
    join public.meta_comptes m on m.user_id = j.user_id and m.id = j.compte_id
    left join lateral (
      select y.valeur_dollar from public.meta_taux_periodes y
      where y.user_id = j.user_id and y.devise = m.devise and y.depuis <= j.jour order by y.depuis desc limit 1
    ) p on true
    left join lateral (
      select x.valeur_dollar from public.meta_taux x where x.devise = m.devise and x.jour <= j.jour order by x.jour desc limit 1
    ) t on true
    where c.sur_meta
    group by 1, j.resultat_type
  ),
  -- Les autres : leurs ads importées, au mois de leur dernier import.
  importes as (
    select date_trunc('month', coalesce(x.resultats_au, c.debut, current_date))::date as mois, sum(x.depense_usd) as dollars, sum(x.resultat)::numeric as resultats, ''::text as resultat_type
    from camp c
    join public.adsets a on a.campagne_id = c.id
    join public.ads x on x.adset_id = a.id
    where not c.sur_meta
    group by 1
  ),
  depenses as (
    select mois, sum(dollars) as dollars from (select mois, dollars from meta union all select mois, dollars from importes) u group by mois
  ),
  -- Ce que Meta compte dans le mois : un seul genre de résultat se dit, plusieurs ne s'additionnent pas.
  comptes as (
    select mois, sum(resultats) as resultats, count(distinct resultat_type) filter (where resultat_type <> '') as genres, max(resultat_type) filter (where resultat_type <> '') as resultat_type
    from (select mois, resultats, resultat_type from meta where coalesce(resultats, 0) > 0 union all select mois, resultats, resultat_type from importes where coalesce(resultats, 0) > 0) u
    group by mois
  ),
  mois as (
    select mois from depenses where dollars > 0
    union select mois from comptes
    union select r.mois from public.resultats_reels r join b on b.id = r.budget_id
  ),
  cumul as (
    select m.mois, coalesce(d.dollars, 0) as dollars, sum(coalesce(d.dollars, 0)) over (order by m.mois) as jusquici
    from mois m left join depenses d on d.mois = m.mois
  ),
  lignes as (
    select c.mois, c.dollars,
      case when b.dollars > 0
        then least(b.budget, round(b.budget * c.jusquici / b.dollars)) - least(b.budget, round(b.budget * (c.jusquici - c.dollars) / b.dollars))
        else 0 end as consomme
    from cumul c, b
  )
  select case when (select q from qui) is null then null else jsonb_build_object(
    'qui', (select q from qui),
    'budget', (select budget from b),
    'mois', coalesce((
      select jsonb_agg(jsonb_build_object(
        'mois', l.mois,
        'dollars', case when (select q from qui) = 'moi' then round(l.dollars, 2) end,
        'consomme', l.consomme,
        'resultats', case when k.genres = 1 then round(k.resultats) end,
        'resultat_type', case when k.genres = 1 then k.resultat_type else '' end,
        'rendez_vous', r.rendez_vous,
        'ventes', r.ventes,
        'chiffre_affaires', r.chiffre_affaires,
        'saisi_par', r.saisi_par,
        'saisi_le', r.saisi_le
      ) order by l.mois desc)
      from lignes l
      left join comptes k on k.mois = l.mois
      left join public.resultats_reels r on r.budget_id = p_budget and r.mois = l.mois
    ), '[]'::jsonb)
  ) end;
$$;
revoke execute on function public.resultats_du_budget(uuid) from public, anon;
grant execute on function public.resultats_du_budget(uuid) to authenticated;
