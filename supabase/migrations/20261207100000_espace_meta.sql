-- Les chiffres d'une campagne du plan, à un seul endroit, pour tous les espaces clients.
-- Reliée à Meta et publiée (ou reliée à la main par moi) : ses chiffres viennent de Meta, la dépense en dollars
-- au taux de chaque jour. Envoyée en brouillon mais pas publiée : rien de Meta n'est montré. Sinon : l'import à la main.
create or replace function public.campagne_sur_meta(p_campagne uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select k.meta_campagne_id is not null and (k.meta_publiee_le is not null or k.meta_envoyee_le is null)
    from public.campagnes k where k.id = p_campagne
  ), false);
$$;

create or replace function public.campagne_depense_usd(p_campagne uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.campagne_sur_meta(p_campagne) then coalesce((
      select round(sum(d.dollars), 2) from public.campagnes k
      join public.meta_dollars_ads d on d.user_id = k.user_id and d.campagne_id = k.meta_campagne_id
      where k.id = p_campagne
    ), 0)
    else coalesce((
      select sum(x.depense_usd) from public.adsets a join public.ads x on x.adset_id = a.id where a.campagne_id = p_campagne
    ), 0)
  end;
$$;

create or replace function public.campagne_resultat(p_campagne uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.campagne_sur_meta(p_campagne) then coalesce((
      select round(t.resultats) from public.campagnes k
      join public.meta_totaux t on t.user_id = k.user_id and t.niveau = 'campagne' and t.id = k.meta_campagne_id
      where k.id = p_campagne
    ), 0)
    else coalesce((
      select sum(x.resultat) from public.adsets a join public.ads x on x.adset_id = a.id where a.campagne_id = p_campagne
    ), 0)
  end;
$$;

-- Un ad set d'une campagne suivie sur Meta : son résultat sur Meta s'il y a été créé, sinon rien.
create or replace function public.adset_resultat(p_adset uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.campagne_sur_meta(a.campagne_id) then (
      select round(t.resultats) from public.meta_totaux t
      where t.user_id = a.user_id and t.niveau = 'adset' and t.id = a.meta_adset_id
    )
    else coalesce((select sum(x.resultat) from public.ads x where x.adset_id = a.id), 0)
  end
  from public.adsets a where a.id = p_adset;
$$;

revoke execute on function public.campagne_sur_meta(uuid), public.campagne_depense_usd(uuid),
  public.campagne_resultat(uuid), public.adset_resultat(uuid) from public, anon, authenticated;

-- L'espace du client et celui de l'agence lisent ces chiffres-là.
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
      public.campagne_resultat(k.id) as resultat,
      public.campagne_depense_usd(k.id) as depense_usd,
      public.campagne_sur_meta(k.id) as sur_meta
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
            'resultat', case when (select voit_adsets from moi) = 'resultats' then public.adset_resultat(a.id) end,
            'ads', (
              select coalesce(jsonb_agg(jsonb_build_object(
                'ordre', x.ordre, 'lien_type', x.lien_type, 'lien_url', x.lien_url, 'drive_url', x.drive_url, 'creatif', x.creatif,
                'resultat', case when (select voit_adsets from moi) = 'resultats' and not k.sur_meta then x.resultat end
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
      coalesce((select sum(public.campagne_depense_usd(k.id)) from public.campagnes k where k.budget_id = b.id), 0) as depense_usd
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

-- Les mêmes chiffres, pour moi : mes pages lisent la dépense et le résultat de Meta pour ces campagnes-là.
create or replace view public.campagnes_chiffres_meta with (security_invoker = true) as
select
  k.id as campagne_id,
  coalesce((
    select round(t.resultats) from public.meta_totaux t
    where t.user_id = k.user_id and t.niveau = 'campagne' and t.id = k.meta_campagne_id
  ), 0) as resultat,
  coalesce((
    select round(sum(d.dollars), 2) from public.meta_dollars_ads d
    where d.user_id = k.user_id and d.campagne_id = k.meta_campagne_id
  ), 0) as depense_usd
from public.campagnes k
where k.meta_campagne_id is not null and (k.meta_publiee_le is not null or k.meta_envoyee_le is null);
revoke all on public.campagnes_chiffres_meta from public, anon;
grant select on public.campagnes_chiffres_meta to authenticated;
