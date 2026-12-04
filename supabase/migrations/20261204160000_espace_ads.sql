-- Outil central de l'agence, lot 5 : les Ads dans l'espace d'un client, et le bon de commande créé par une entreprise.
-- Le client voit son budget, ce qu'il a consommé au prix convenu, et pour chaque campagne l'objectif, le résultat et l'écart.
-- Jamais le coût de la période, le compte pub, le budget en dollars, le taux, la part gardée ni la marge.

-- Un bon de commande créé par un client attend mon accord, sans leviers. Je l'accepte (avec mes leviers) ou je le refuse (avec un motif).
alter table public.budgets
  add column cree_par_client boolean not null default false,
  add column refus_motif text not null default '',
  add column repondu_le date;

-- Chaque budget créé est contrôlé ici, même inséré directement.
-- De mon côté : comme avant (bon de commande ouvert tout de suite, ou budget payé d'avance sur sa facture payée).
-- Côté client : seulement par la fonction espace_creer_bc, pour son propre client en mode « Bon de commande » ;
-- le bon de commande prend le prochain numéro de MA série et attend mon accord.
create or replace function public.controler_budget()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_mode text;
  v_facture record;
  v_espace record;
  v_prefixe text;
  v_numero integer;
begin
  new.created_at := now();
  new.termine_le := null;
  new.facture_fin_id := null;
  new.refus_motif := '';
  new.repondu_le := null;

  if (select public.est_client()) then
    select e.client_id, e.gerant into v_espace from public.espaces e where e.user_id = (select auth.uid());
    if not found or v_espace.client_id <> new.client_id then
      raise exception 'Ce client est introuvable';
    end if;
    select c.budget_ads into v_mode from public.clients c where c.id = new.client_id;
    if v_mode is distinct from 'bc' then
      raise exception 'Ce client n’est pas en mode « Bon de commande »';
    end if;
    insert into public.profil (user_id) values (v_espace.gerant) on conflict (user_id) do nothing;
    update public.profil set prochain_bc = prochain_bc + 1
      where user_id = v_espace.gerant
      returning prefixe_bc, prochain_bc - 1 into v_prefixe, v_numero;
    new.user_id := v_espace.gerant;
    new.genre := 'bc';
    new.numero := v_prefixe || lpad(v_numero::text, 3, '0');
    new.facture_id := null;
    new.date := (now() at time zone 'Africa/Algiers')::date;
    new.commission_pct := null;
    new.part_pct := null;
    new.taux := null;
    new.transaction_pct := null;
    new.etat := 'attente';
    new.cree_par_client := true;
    return new;
  end if;

  select c.budget_ads into v_mode from public.clients c where c.id = new.client_id and c.user_id = (select auth.uid());
  if v_mode is null then
    raise exception 'Ce client est introuvable';
  end if;
  new.user_id := (select auth.uid());
  new.etat := 'ouvert';
  new.cree_par_client := false;
  if new.commission_pct is null or new.part_pct is null or new.taux is null or new.transaction_pct is null then
    raise exception 'Les leviers du budget sont incomplets';
  end if;
  if new.genre = 'bc' then
    if v_mode <> 'bc' then
      raise exception 'Ce client n’est pas en mode « Bon de commande »';
    end if;
    new.facture_id := null;
    new.numero := public.prendre_numero('bc');
  else
    if v_mode <> 'avance' then
      raise exception 'Ce client n’est pas en mode « Payé d’avance »';
    end if;
    new.numero := null;
    select f.client_id, f.statut, f.total, f.reste, f.avoir into v_facture from public.factures_vue f where f.id = new.facture_id;
    if not found or v_facture.client_id <> new.client_id then
      raise exception 'Cette facture n’est pas celle de ce client';
    end if;
    if v_facture.statut <> 'validee' or v_facture.reste > 0 or v_facture.avoir > 0 then
      raise exception 'La facture d’avance doit être validée et payée, sans avoir';
    end if;
    if v_facture.total <> new.budget + round(new.budget * new.commission_pct / 100) then
      raise exception 'Le budget et sa commission ne font pas le total de la facture';
    end if;
  end if;
  return new;
end;
$$;

-- J'accepte un bon de commande créé par un client : je fige mes leviers, et son budget s'ouvre.
create function public.accepter_budget(p_budget uuid, p_commission numeric, p_part numeric, p_taux numeric, p_transaction numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget record;
begin
  select b.id, b.etat into v_budget
    from public.budgets b where b.id = p_budget and b.user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Ce bon de commande est introuvable';
  end if;
  if v_budget.etat <> 'attente' then
    raise exception 'Ce bon de commande n’attend plus de réponse';
  end if;
  if p_commission is null or p_part is null or p_taux is null or p_transaction is null then
    raise exception 'Les leviers du budget sont incomplets';
  end if;
  update public.budgets
    set commission_pct = p_commission, part_pct = p_part, taux = p_taux, transaction_pct = p_transaction,
        etat = 'ouvert', repondu_le = (now() at time zone 'Africa/Algiers')::date
    where id = v_budget.id;
end;
$$;

-- Je refuse un bon de commande créé par un client : toujours avec un motif, que le client lit.
create function public.refuser_budget(p_budget uuid, p_motif text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget record;
begin
  select b.id, b.etat into v_budget
    from public.budgets b where b.id = p_budget and b.user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Ce bon de commande est introuvable';
  end if;
  if v_budget.etat <> 'attente' then
    raise exception 'Ce bon de commande n’attend plus de réponse';
  end if;
  if coalesce(btrim(p_motif), '') = '' then
    raise exception 'Un refus demande un motif';
  end if;
  update public.budgets set etat = 'refuse', refus_motif = left(btrim(p_motif), 500), repondu_le = (now() at time zone 'Africa/Algiers')::date where id = v_budget.id;
end;
$$;

-- Demandes d'un client : aujourd'hui, une demande de campagne écrite par une entreprise.
create table public.demandes (
  id uuid primary key default gen_random_uuid(),
  -- Moi : le propriétaire de la fiche client.
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  genre text not null default 'campagne' check (genre in ('campagne')),
  texte text not null check (texte <> ''),
  etat text not null default 'envoyee' check (etat in ('envoyee', 'traitee')),
  created_at timestamptz not null default now(),
  traitee_le date
);
create index demandes_client on public.demandes (client_id, created_at desc);

alter table public.demandes enable row level security;
create policy "gerant" on public.demandes for all to authenticated
  using (user_id = (select auth.uid()) and not (select public.est_client()))
  with check (user_id = (select auth.uid()) and not (select public.est_client()));
revoke all on table public.demandes from anon, authenticated;
grant select, update, delete on table public.demandes to authenticated;

-- ---------- Ce que fait et voit le client ----------

-- Une entreprise (ou une agence) en mode « Bon de commande » crée son bon de commande : le budget seulement.
create function public.espace_creer_bc(p_budget integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
  v_id uuid;
begin
  select e.client_id into v_client
    from public.espaces e join public.clients c on c.id = e.client_id
    where e.user_id = (select auth.uid()) and c.budget_ads = 'bc' and c.type in ('pro', 'agence');
  if v_client is null then
    raise exception 'Votre espace ne crée pas de bon de commande';
  end if;
  if p_budget is null or p_budget <= 0 or p_budget > 2000000000 then
    raise exception 'Indiquez votre budget';
  end if;
  if (select count(*) from public.budgets b where b.client_id = v_client and b.etat = 'attente') >= 5 then
    raise exception 'Plusieurs bons de commande attendent déjà la réponse de votre agence';
  end if;
  insert into public.budgets (client_id, genre, budget) values (v_client, 'bc', p_budget) returning id into v_id;
  return v_id;
end;
$$;

-- Une entreprise demande une campagne, avec ses mots.
create function public.espace_demander_campagne(p_texte text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_espace record;
begin
  select e.client_id, e.gerant into v_espace from public.espaces e where e.user_id = (select auth.uid());
  if not found then
    raise exception 'Votre espace est introuvable';
  end if;
  if coalesce(btrim(p_texte), '') = '' then
    raise exception 'Écrivez votre demande';
  end if;
  if (select count(*) from public.demandes d where d.client_id = v_espace.client_id and d.etat = 'envoyee') >= 10 then
    raise exception 'Plusieurs demandes attendent déjà la réponse de votre agence';
  end if;
  insert into public.demandes (user_id, client_id, genre, texte)
    values (v_espace.gerant, v_espace.client_id, 'campagne', left(btrim(p_texte), 1000));
end;
$$;

-- Ses budgets, ses demandes et ses campagnes, en dinars au prix convenu.
-- Le budget d'une campagne et ce qu'elle a consommé sont sa part du budget vendu : (dollars de la campagne ÷ vrai budget pub en
-- dollars) × budget vendu. Seul le résultat de cette règle de trois sort d'ici.
create function public.espace_ads()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with moi as (
    select c.id, c.voit_adsets
    from public.espaces e join public.clients c on c.id = e.client_id
    where e.user_id = (select auth.uid())
  ),
  mes_budgets as (
    select b.*,
      case
        when b.part_pct is not null and b.taux is not null and b.transaction_pct is not null and b.taux > 0
        then round(round(b.budget * b.part_pct / 100) / (round(b.taux * (100 + b.transaction_pct)) / 100), 2)
      end as dollars
    from public.budgets b join moi on moi.id = b.client_id
  ),
  mes_campagnes as (
    select k.*, b.budget as budget_vendu, b.dollars,
      coalesce((select sum(x.resultat) from public.adsets a join public.ads x on x.adset_id = a.id where a.campagne_id = k.id), 0) as resultat,
      coalesce((select sum(x.depense_usd) from public.adsets a join public.ads x on x.adset_id = a.id where a.campagne_id = k.id), 0) as depense_usd
    from public.campagnes k join mes_budgets b on b.id = k.budget_id
  )
  select jsonb_build_object(
    'budgets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'genre', b.genre, 'numero', b.numero, 'facture_numero', f.numero, 'date', b.date, 'budget', b.budget,
        'etat', b.etat, 'commission_pct', case when b.etat in ('ouvert', 'termine') then b.commission_pct end,
        'cree_par_client', b.cree_par_client, 'refus_motif', b.refus_motif, 'repondu_le', b.repondu_le, 'termine_le', b.termine_le,
        'consomme', case when b.dollars > 0
          then least(b.budget, round(b.budget * coalesce((select sum(k.depense_usd) from mes_campagnes k where k.budget_id = b.id), 0) / b.dollars))
          else 0 end,
        'facturee', b.facture_fin_id is not null,
        'paye_le', (select max(p.date) from public.paiements p where p.facture_id = b.facture_id)
      ) order by b.created_at desc)
      from mes_budgets b left join public.factures f on f.id = b.facture_id
    ), '[]'::jsonb),
    'demandes', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'texte', d.texte, 'etat', d.etat, 'date', (d.created_at at time zone 'Africa/Algiers')::date, 'traitee_le', d.traitee_le) order by d.created_at desc)
      from public.demandes d join moi on moi.id = d.client_id
    ), '[]'::jsonb),
    'campagnes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'budget_id', k.budget_id, 'ordre', k.ordre, 'nom', k.nom, 'plateforme', k.plateforme, 'objectif', k.objectif,
        'zone', k.zone, 'etat', k.etat, 'debut', k.debut, 'fin', k.fin,
        'budget_da', case when k.dollars > 0 then round(k.budget_vendu * k.budget_usd / k.dollars) else 0 end,
        'consomme_da', case when k.dollars > 0
          then least(round(k.budget_vendu * k.budget_usd / k.dollars), round(k.budget_vendu * k.depense_usd / k.dollars))
          else 0 end,
        'objectif_calcule', k.objectif_calcule, 'resultat', k.resultat,
        'adsets', case when (select voit_adsets from moi) = 'caches' then null else (
          select coalesce(jsonb_agg(jsonb_build_object(
            'ordre', a.ordre, 'ciblage', a.ciblage,
            'objectif_calcule', case when (select voit_adsets from moi) = 'resultats' then a.objectif_calcule end,
            'resultat', case when (select voit_adsets from moi) = 'resultats'
              then (select coalesce(sum(x.resultat), 0) from public.ads x where x.adset_id = a.id) end,
            'ads', (
              select coalesce(jsonb_agg(jsonb_build_object(
                'ordre', x.ordre, 'lien_type', x.lien_type, 'lien_url', x.lien_url, 'drive_url', x.drive_url, 'creatif', x.creatif,
                'resultat', case when (select voit_adsets from moi) = 'resultats' then x.resultat end
              ) order by x.ordre), '[]'::jsonb)
              from public.ads x where x.adset_id = a.id
            )
          ) order by a.ordre), '[]'::jsonb)
          from public.adsets a where a.campagne_id = k.id
        ) end
      ) order by k.created_at, k.ordre)
      from mes_campagnes k
    ), '[]'::jsonb)
  );
$$;

revoke execute on function
  public.accepter_budget(uuid, numeric, numeric, numeric, numeric), public.refuser_budget(uuid, text),
  public.espace_creer_bc(integer), public.espace_demander_campagne(text), public.espace_ads()
  from public, anon;
grant execute on function
  public.accepter_budget(uuid, numeric, numeric, numeric, numeric), public.refuser_budget(uuid, text),
  public.espace_creer_bc(integer), public.espace_demander_campagne(text), public.espace_ads()
  to authenticated;
