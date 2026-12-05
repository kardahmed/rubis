-- Lot 6.2 : l'espace d'une agence partenaire. Elle ajoute, renomme et retire ses clients, partage leurs accès,
-- crée leurs bons de commande, demande des campagnes pour eux, et voit leurs campagnes, à son prix.
-- Comme pour tout client : seulement par ces fonctions, jamais par les tables.

-- Un client de l'agence connectée, sinon rien. Réservé aux fonctions ci-dessous.
create or replace function public.espace_client_agence(p_client uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.espaces e
  join public.clients c on c.agence_id = e.client_id
  where e.user_id = (select auth.uid()) and c.id = p_client;
$$;
revoke execute on function public.espace_client_agence(uuid) from public, anon, authenticated;

-- Le contrôle des budgets : une agence crée aussi les bons de commande de ses clients.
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
    -- Le client lui-même, ou, pour une agence, un de ses clients.
    if not found or (v_espace.client_id <> new.client_id
      and not exists (select 1 from public.clients c where c.id = new.client_id and c.agence_id = v_espace.client_id)) then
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

-- Les budgets, les demandes et les campagnes d'un client, en dinars au prix convenu (même calcul qu'avant).
-- Réservé aux fonctions ci-dessous : le client pour lui-même, l'agence pour ses clients.
create or replace function public.espace_ads_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with moi as (
    select c.id, c.voit_adsets
    from public.clients c
    where c.id = p_client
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
revoke execute on function public.espace_ads_de(uuid) from public, anon, authenticated;

create or replace function public.espace_ads()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_ads_de((select e.client_id from public.espaces e where e.user_id = (select auth.uid())));
$$;

-- L'agence : les budgets, les demandes et les campagnes d'un de ses clients.
create or replace function public.espace_agence_ads(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_ads_de(public.espace_client_agence(p_client));
$$;

-- L'agence : ses clients, avec leurs accès, leurs campagnes actives, leur budget consommé et disponible (bons de commande en cours).
create or replace function public.espace_agence_clients()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ag as (
    select a.id from public.espaces e join public.clients a on a.id = e.client_id
    where e.user_id = (select auth.uid()) and a.type = 'agence'
  ),
  cl as (select c.* from public.clients c join ag on c.agence_id = ag.id),
  bud as (
    select b.client_id, b.id, b.budget, b.etat,
      case
        when b.part_pct is not null and b.taux is not null and b.transaction_pct is not null and b.taux > 0
        then round(round(b.budget * b.part_pct / 100) / (round(b.taux * (100 + b.transaction_pct)) / 100), 2)
      end as dollars,
      coalesce((
        select sum(x.depense_usd) from public.campagnes k
        join public.adsets a on a.campagne_id = k.id join public.ads x on x.adset_id = a.id
        where k.budget_id = b.id
      ), 0) as depense_usd
    from public.budgets b join cl on cl.id = b.client_id
  ),
  conso as (
    select bud.*, case when bud.dollars > 0 then least(bud.budget, greatest(0, round(bud.budget * bud.depense_usd / bud.dollars))) else 0 end as consomme
    from bud
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'nom', c.nom, 'ajoute_le', (c.created_at at time zone 'Africa/Algiers')::date, 'ajoute_par_agence', c.ajoute_par_agence,
    'acces', case when cardinality(c.plateformes) > 0 and not exists (
        select 1 from unnest(c.plateformes) p(nom)
        where not exists (select 1 from public.acces_plateformes x where x.client_id = c.id and x.plateforme = p.nom and x.recu_le is not null)
      ) then 'recus' else 'afaire' end,
    'budgets', (select count(*) from conso where conso.client_id = c.id),
    'actives', (select count(*) from public.campagnes k join conso on conso.id = k.budget_id where conso.client_id = c.id and k.etat = 'encours'),
    'depense', (select sum(conso.consomme) from conso where conso.client_id = c.id and conso.etat = 'ouvert'),
    'dispo', (select sum(conso.budget - conso.consomme) from conso where conso.client_id = c.id and conso.etat = 'ouvert')
  ) order by c.nom), '[]'::jsonb)
  from cl c;
$$;

-- L'agence : un de ses clients, ses plateformes demandées et où en sont ses accès.
create or replace function public.espace_agence_client(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'client', jsonb_build_object(
      'id', c.id, 'nom', c.nom, 'budget_ads', c.budget_ads, 'voit_adsets', c.voit_adsets,
      'plateformes', to_jsonb(c.plateformes), 'tracking_ok_le', c.tracking_ok_le,
      'ajoute_le', (c.created_at at time zone 'Africa/Algiers')::date
    ),
    'acces', coalesce((
      select jsonb_agg(jsonb_build_object('plateforme', a.plateforme, 'fait_le', a.fait_le, 'recu_le', a.recu_le))
      from public.acces_plateformes a where a.client_id = c.id
    ), '[]'::jsonb)
  )
  from public.clients c
  where c.id = public.espace_client_agence(p_client);
$$;

-- L'agence ajoute un client : son nom seulement. Il prend les réglages de l'agence et arrive avec « Accès à partager ».
create or replace function public.espace_agence_ajouter_client(p_nom text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agence record;
  v_id uuid;
begin
  select a.id, a.user_id, a.budget_ads, a.gestion, a.gestion_pct, a.voit_adsets, a.plateformes into v_agence
    from public.espaces e join public.clients a on a.id = e.client_id
    where e.user_id = (select auth.uid()) and a.type = 'agence';
  if not found then
    raise exception 'Votre espace n’ajoute pas de client';
  end if;
  if coalesce(btrim(p_nom), '') = '' then
    raise exception 'Indiquez le nom du client';
  end if;
  if (select count(*) from public.clients c where c.agence_id = v_agence.id) >= 300 then
    raise exception 'Vous avez déjà beaucoup de clients : écrivez à votre agence';
  end if;
  insert into public.clients (user_id, type, nom, agence_id, ajoute_par_agence, budget_ads, gestion, gestion_pct, voit_adsets, plateformes)
    values (v_agence.user_id, 'pro', left(regexp_replace(btrim(p_nom), '\s+', ' ', 'g'), 160), v_agence.id, true,
      v_agence.budget_ads, v_agence.gestion, v_agence.gestion_pct, v_agence.voit_adsets, v_agence.plateformes)
    returning id into v_id;
  return v_id;
end;
$$;

-- L'agence renomme un de ses clients.
create or replace function public.espace_agence_renommer_client(p_client uuid, p_nom text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := public.espace_client_agence(p_client);
begin
  if v_client is null then
    raise exception 'Ce client est introuvable';
  end if;
  if coalesce(btrim(p_nom), '') = '' then
    raise exception 'Indiquez le nom du client';
  end if;
  update public.clients set nom = left(regexp_replace(btrim(p_nom), '\s+', ' ', 'g'), 160) where id = v_client;
end;
$$;

-- L'agence retire un client qui n'a ni bon de commande ni campagne : les autres gardent leur historique.
create or replace function public.espace_agence_retirer_client(p_client uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := public.espace_client_agence(p_client);
begin
  if v_client is null then
    raise exception 'Ce client est introuvable';
  end if;
  if exists (select 1 from public.budgets b where b.client_id = v_client) then
    raise exception 'Ce client a un bon de commande : il ne se retire pas';
  end if;
  delete from public.clients where id = v_client;
end;
$$;

-- L'agence dit « C'est fait » pour une plateforme demandée à un de ses clients.
create or replace function public.espace_agence_acces_fait(p_client uuid, p_plateforme text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
begin
  select c.id into v_client from public.clients c
    where c.id = public.espace_client_agence(p_client) and p_plateforme = any (c.plateformes);
  if v_client is null then
    raise exception 'Cette plateforme n’est pas demandée pour ce client';
  end if;
  insert into public.acces_plateformes (client_id, plateforme, fait_le)
    values (v_client, p_plateforme, current_date)
    on conflict (client_id, plateforme) do update
      set fait_le = coalesce(public.acces_plateformes.fait_le, excluded.fait_le);
end;
$$;

-- L'agence crée le bon de commande d'un de ses clients : le budget seulement. Il attend mon accord.
create or replace function public.espace_agence_creer_bc(p_client uuid, p_budget integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
  v_id uuid;
begin
  select c.id into v_client from public.clients c
    where c.id = public.espace_client_agence(p_client) and c.budget_ads = 'bc';
  if v_client is null then
    raise exception 'Ce client n’est pas en mode bon de commande';
  end if;
  if p_budget is null or p_budget <= 0 or p_budget > 2000000000 then
    raise exception 'Indiquez le budget';
  end if;
  if (select count(*) from public.budgets b where b.client_id = v_client and b.etat = 'attente') >= 5 then
    raise exception 'Plusieurs bons de commande attendent déjà la réponse de votre agence';
  end if;
  insert into public.budgets (client_id, genre, budget) values (v_client, 'bc', p_budget) returning id into v_id;
  return v_id;
end;
$$;

-- L'agence demande une campagne pour un de ses clients.
create or replace function public.espace_agence_demander(p_client uuid, p_texte text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := public.espace_client_agence(p_client);
  v_gerant uuid;
begin
  if v_client is null then
    raise exception 'Ce client est introuvable';
  end if;
  if coalesce(btrim(p_texte), '') = '' then
    raise exception 'Écrivez votre demande';
  end if;
  if (select count(*) from public.demandes d where d.client_id = v_client and d.etat = 'envoyee') >= 10 then
    raise exception 'Plusieurs demandes attendent déjà la réponse de votre agence';
  end if;
  select c.user_id into v_gerant from public.clients c where c.id = v_client;
  insert into public.demandes (user_id, client_id, genre, texte)
    values (v_gerant, v_client, 'campagne', left(btrim(p_texte), 1000));
end;
$$;

-- L'agence : les demandes de campagne de tous ses clients, avec le client et la campagne préparée.
create or replace function public.espace_agence_demandes()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'client_id', c.id, 'client_nom', c.nom, 'texte', d.texte, 'etat', d.etat,
    'date', (d.created_at at time zone 'Africa/Algiers')::date, 'traitee_le', d.traitee_le, 'campagne', k.nom
  ) order by d.created_at desc), '[]'::jsonb)
  from public.espaces e
  join public.clients c on c.agence_id = e.client_id
  join public.demandes d on d.client_id = c.id
  left join public.campagnes k on k.id = d.campagne_id
  where e.user_id = (select auth.uid());
$$;

revoke execute on function
  public.espace_agence_ads(uuid), public.espace_agence_clients(), public.espace_agence_client(uuid),
  public.espace_agence_ajouter_client(text), public.espace_agence_renommer_client(uuid, text), public.espace_agence_retirer_client(uuid),
  public.espace_agence_acces_fait(uuid, text), public.espace_agence_creer_bc(uuid, integer), public.espace_agence_demander(uuid, text),
  public.espace_agence_demandes()
  from public, anon;
grant execute on function
  public.espace_agence_ads(uuid), public.espace_agence_clients(), public.espace_agence_client(uuid),
  public.espace_agence_ajouter_client(text), public.espace_agence_renommer_client(uuid, text), public.espace_agence_retirer_client(uuid),
  public.espace_agence_acces_fait(uuid, text), public.espace_agence_creer_bc(uuid, integer), public.espace_agence_demander(uuid, text),
  public.espace_agence_demandes()
  to authenticated;
