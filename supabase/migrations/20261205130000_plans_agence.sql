-- Lot 6.3 : le plan média qu'une agence partenaire crée pour un de ses clients, sur un bon de commande ouvert.
-- Réglée sur « Les campagnes », elle crée ses campagnes ; sur « Tout », aussi leurs ad sets et leurs ads.
-- Le plan reste chez elle tant qu'il est en brouillon, puis elle l'envoie. Je le vérifie : j'ajoute le compte pub et le coût
-- de chaque campagne, et je l'accepte (ses campagnes entrent alors dans le plan média, « À lancer »), ou je le refuse avec un motif.
-- L'agence n'y touche que par les fonctions « espace_agence_… », jamais par la table.

create table if not exists public.plans_agence (
  id uuid primary key default gen_random_uuid(),
  -- Moi : le plan est sur un de mes bons de commande.
  user_id uuid not null references auth.users (id) on delete cascade,
  budget_id uuid not null unique references public.budgets (id) on delete cascade,
  -- Ce que l'agence pouvait créer quand elle a enregistré le plan.
  niveau text not null check (niveau in ('campagnes', 'tout')),
  etat text not null default 'brouillon' check (etat in ('brouillon', 'envoye', 'refuse', 'accepte')),
  -- Ses campagnes, telles qu'elle les a saisies (budgets en dinars, à son prix). Rubis les relit et les contrôle.
  campagnes jsonb not null default '[]'::jsonb check (jsonb_typeof(campagnes) = 'array'),
  -- Jour de création du plan : il entre dans le nom des campagnes.
  cree_le date not null default ((now() at time zone 'Africa/Algiers')::date),
  envoye_le timestamptz,
  -- Mon refus : le motif choisi et sa précision.
  motif text not null default '',
  detail text not null default '',
  repondu_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.plans_agence enable row level security;
drop policy if exists "proprietaire" on public.plans_agence;
create policy "proprietaire" on public.plans_agence for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.plans_agence;
create policy "sauf_clients" on public.plans_agence as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.plans_agence from anon, authenticated;
grant select, insert, update, delete on table public.plans_agence to authenticated;

-- Le plan d'un bon de commande d'un client de l'agence connectée, avec ce qu'il faut pour le créer :
-- ce qu'elle peut créer, les plateformes demandées pour ce client, mes limites d'ad sets et d'ads.
-- Une fois le plan accepté : le lien, le créatif et son statut du premier ad de chaque campagne.
create or replace function public.espace_agence_plan(p_budget uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'niveau', ag.plan_agence,
    'client', jsonb_build_object('id', c.id, 'nom', c.nom, 'plateformes', to_jsonb(c.plateformes)),
    'bc', jsonb_build_object('id', b.id, 'genre', b.genre, 'numero', b.numero, 'date', b.date, 'budget', b.budget, 'etat', b.etat, 'repondu_le', b.repondu_le),
    'limites', coalesce((select pr.limites_ads from public.profil pr where pr.user_id = b.user_id), '{}'::jsonb),
    'campagnes', (select count(*) from public.campagnes k where k.budget_id = b.id),
    'plan', (
      select jsonb_build_object(
        'id', p.id, 'niveau', p.niveau, 'etat', p.etat, 'campagnes', p.campagnes, 'cree_le', p.cree_le, 'envoye_le', p.envoye_le,
        'motif', p.motif, 'detail', p.detail, 'repondu_le', p.repondu_le
      )
      from public.plans_agence p where p.budget_id = b.id
    ),
    'liens', case when exists (select 1 from public.plans_agence p where p.budget_id = b.id and p.etat = 'accepte') then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'campagne_id', k.id, 'lien_type', x.lien_type, 'lien_url', x.lien_url, 'drive_url', x.drive_url, 'creatif', x.creatif
      ) order by k.ordre), '[]'::jsonb)
      from public.campagnes k
      join lateral (
        select y.lien_type, y.lien_url, y.drive_url, y.creatif
        from public.adsets a join public.ads y on y.adset_id = a.id
        where a.campagne_id = k.id
        order by a.ordre, y.ordre
        limit 1
      ) x on true
      where k.budget_id = b.id
    ) else '[]'::jsonb end
  )
  from public.budgets b
  join public.clients c on c.id = b.client_id
  join public.clients ag on ag.id = c.agence_id
  where b.id = p_budget and c.id = public.espace_client_agence(b.client_id);
$$;

-- L'agence enregistre son plan en brouillon, ou l'envoie. Seulement sur un bon de commande ouvert, sans campagne,
-- quand je la laisse créer son plan (« Les campagnes » ou « Tout »), et tant que le plan n'est ni envoyé ni accepté.
create or replace function public.espace_agence_enregistrer_plan(p_budget uuid, p_campagnes jsonb, p_envoyer boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget record;
  v_niveau text;
  v_plan record;
begin
  select b.id, b.user_id, b.etat, b.client_id into v_budget
  from public.budgets b
  where b.id = p_budget and b.client_id = public.espace_client_agence(b.client_id);
  if not found then
    raise exception 'Ce bon de commande est introuvable';
  end if;
  if v_budget.etat <> 'ouvert' then
    raise exception 'Ce bon de commande n’est pas ouvert';
  end if;
  select ag.plan_agence into v_niveau
  from public.clients c join public.clients ag on ag.id = c.agence_id
  where c.id = v_budget.client_id;
  if v_niveau is null or v_niveau not in ('campagnes', 'tout') then
    raise exception 'Le plan média de ce client est préparé par votre agence';
  end if;
  if exists (select 1 from public.campagnes k where k.budget_id = p_budget) then
    raise exception 'Ce bon de commande a déjà son plan média';
  end if;
  if p_campagnes is null or jsonb_typeof(p_campagnes) <> 'array' or jsonb_array_length(p_campagnes) > 50 or pg_column_size(p_campagnes) > 300000 then
    raise exception 'Ce plan est trop long';
  end if;

  select p.id, p.etat into v_plan from public.plans_agence p where p.budget_id = p_budget for update;
  if found then
    if v_plan.etat in ('envoye', 'accepte') then
      raise exception 'Ce plan a déjà été envoyé';
    end if;
    update public.plans_agence
    set campagnes = p_campagnes,
        niveau = v_niveau,
        etat = case when p_envoyer then 'envoye' when etat = 'refuse' then 'refuse' else 'brouillon' end,
        envoye_le = case when p_envoyer then now() else envoye_le end,
        updated_at = now()
    where id = v_plan.id;
  else
    insert into public.plans_agence (user_id, budget_id, niveau, etat, campagnes, envoye_le)
    values (v_budget.user_id, p_budget, v_niveau, case when p_envoyer then 'envoye' else 'brouillon' end, p_campagnes, case when p_envoyer then now() end);
  end if;
end;
$$;

-- Tous les plans de l'agence connectée, du plus récent au plus ancien : pour reprendre un plan existant.
create or replace function public.espace_agence_plans()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'budget_id', p.budget_id, 'client_id', c.id, 'client', c.nom, 'bc', b.numero, 'etat', p.etat,
    'niveau', p.niveau, 'cree_le', p.cree_le, 'campagnes', p.campagnes
  ) order by p.created_at desc), '[]'::jsonb)
  from public.plans_agence p
  join public.budgets b on b.id = p.budget_id
  join public.clients c on c.id = b.client_id
  where c.agence_id in (select e.client_id from public.espaces e where e.user_id = (select auth.uid()));
$$;

revoke execute on function public.espace_agence_plan(uuid) from public, anon;
revoke execute on function public.espace_agence_enregistrer_plan(uuid, jsonb, boolean) from public, anon;
revoke execute on function public.espace_agence_plans() from public, anon;
grant execute on function public.espace_agence_plan(uuid) to authenticated;
grant execute on function public.espace_agence_enregistrer_plan(uuid, jsonb, boolean) to authenticated;
grant execute on function public.espace_agence_plans() to authenticated;

-- J'accepte le plan d'une agence : ses campagnes, leurs ad sets et leurs ads entrent dans mon plan média, d'un seul coup.
-- Rubis a tout calculé avant (noms, comptes, coûts, budgets en dollars, objectifs calculés) ; ici, tout passe ou rien ne passe.
create or replace function public.accepter_plan_agence(p_plan uuid, p_campagnes jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan record;
  v_c jsonb;
  v_a jsonb;
  v_x jsonb;
  v_campagne uuid;
  v_adset uuid;
begin
  if (select public.est_client()) then
    raise exception 'Réservé à l’agence';
  end if;
  select p.id, p.etat, p.budget_id into v_plan from public.plans_agence p where p.id = p_plan for update;
  if not found then
    raise exception 'Ce plan est introuvable';
  end if;
  if v_plan.etat <> 'envoye' then
    raise exception 'Ce plan n’attend pas de réponse';
  end if;
  if exists (select 1 from public.campagnes k where k.budget_id = v_plan.budget_id) then
    raise exception 'Ce bon de commande a déjà des campagnes';
  end if;
  if jsonb_typeof(p_campagnes) <> 'array' or jsonb_array_length(p_campagnes) = 0 then
    raise exception 'Ce plan n’a pas de campagne';
  end if;

  for v_c in select value from jsonb_array_elements(p_campagnes) loop
    insert into public.campagnes (budget_id, ordre, nom, plateforme, objectif, lieu, zone, compte_id, mode, budget_usd, cout, cpm, objectif_calcule, debut, fin)
    values (
      v_plan.budget_id, (v_c->>'ordre')::integer, v_c->>'nom', v_c->>'plateforme', v_c->>'objectif', coalesce(v_c->>'lieu', ''),
      coalesce(v_c->>'zone', ''), (v_c->>'compte_id')::uuid, v_c->>'mode', (v_c->>'budget_usd')::numeric, (v_c->>'cout')::numeric,
      coalesce((v_c->>'cpm')::boolean, false), (v_c->>'objectif_calcule')::integer, nullif(v_c->>'debut', '')::date, nullif(v_c->>'fin', '')::date
    )
    returning id into v_campagne;
    for v_a in select value from jsonb_array_elements(coalesce(v_c->'adsets', '[]'::jsonb)) loop
      insert into public.adsets (campagne_id, ordre, ciblage, budget_usd, objectif_calcule, audience, placements)
      values (
        v_campagne, (v_a->>'ordre')::integer, coalesce(v_a->>'ciblage', ''), nullif(v_a->>'budget_usd', '')::numeric,
        nullif(v_a->>'objectif_calcule', '')::integer,
        case when jsonb_typeof(v_a->'audience') = 'object' then v_a->'audience' end,
        case when jsonb_typeof(v_a->'placements') = 'object' then v_a->'placements' end
      )
      returning id into v_adset;
      for v_x in select value from jsonb_array_elements(coalesce(v_a->'ads', '[]'::jsonb)) loop
        insert into public.ads (adset_id, ordre, lien_type, lien_url, drive_url, creatif)
        values (v_adset, (v_x->>'ordre')::integer, v_x->>'lien_type', coalesce(v_x->>'lien_url', ''), coalesce(v_x->>'drive_url', ''), v_x->>'creatif');
      end loop;
    end loop;
  end loop;

  update public.plans_agence set etat = 'accepte', repondu_le = now(), updated_at = now() where id = p_plan;
end;
$$;
revoke execute on function public.accepter_plan_agence(uuid, jsonb) from public, anon;
grant execute on function public.accepter_plan_agence(uuid, jsonb) to authenticated;
