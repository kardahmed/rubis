-- Transférer un client entre l'auto-entreprise et la LLC (spec B, demande d'Ahmad du 30/12/2026, « tout en LLC aussi »).
-- Ce qui part avec lui : ses devis non facturés, ses bons de commande sans campagne, ses factures en brouillon, ses campagnes
-- Meta attribuées, ses projets et ses abonnements, convertis au taux saisi (DA pour 1 $ ou 1 €) et repris avec les règles de
-- l'entité d'arrivée (devise, langue, numérotation). Ce qui reste là où c'est né : les factures émises, les devis qui les ont
-- donnés, les budgets payés d'avance et les bons de commande qui ont des campagnes. La fiche de départ reste, cachée des listes,
-- pour son historique ; un retour reprend la même fiche.
begin;

-- Où est le client maintenant : une fiche de l'auto-entreprise partie dans la LLC, ou l'inverse.
alter table public.clients add column if not exists en_llc uuid references public.llc_clients (id) on delete set null;
alter table public.llc_clients add column if not exists en_ae uuid references public.clients (id) on delete set null;
-- Les projets d'un client parti dans la LLC le suivent ; leur fiche de l'auto-entreprise garde l'historique.
alter table public.missions add column if not exists llc_client_id uuid references public.llc_clients (id) on delete set null;

-- L'historique des transferts : chaque ligne relie les deux fiches du même client.
create table if not exists public.transferts_clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  llc_client_id uuid not null references public.llc_clients (id) on delete cascade,
  sens text not null check (sens in ('vers_llc', 'vers_ae')),
  le date not null default current_date,
  -- DA pour une unité de la devise de la LLC.
  taux numeric(12, 4) not null check (taux > 0),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists transferts_clients_client on public.transferts_clients (client_id, created_at desc);
create index if not exists transferts_clients_llc on public.transferts_clients (llc_client_id, created_at desc);
alter table public.transferts_clients enable row level security;
drop policy if exists "proprietaire" on public.transferts_clients;
create policy "proprietaire" on public.transferts_clients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.transferts_clients;
create policy "sauf_clients" on public.transferts_clients as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.transferts_clients from anon, authenticated;
grant select, insert on table public.transferts_clients to authenticated;

-- Un devis envoyé de la LLC ne se supprime pas, sauf quand il part avec son client vers l'auto-entreprise.
create or replace function public.llc_devis_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.statut <> 'brouillon' and coalesce(current_setting('rubis.transfert', true), '') <> 'on' then
      raise exception 'devis envoyé : il ne se supprime plus';
    end if;
    return old;
  end if;
  if not exists (select 1 from public.llc_clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'client introuvable';
  end if;
  if new.facture_id is not null and not exists (select 1 from public.llc_factures f where f.id = new.facture_id and f.user_id = new.user_id) then
    raise exception 'facture introuvable';
  end if;
  if tg_op = 'UPDATE' and old.statut <> 'brouillon' and (
    new.numero, new.client_id, new.date, new.validite, new.devise, new.objet, new.remise_type, new.remise_valeur, new.user_id, new.envoye_le
  ) is distinct from (
    old.numero, old.client_id, old.date, old.validite, old.devise, old.objet, old.remise_type, old.remise_valeur, old.user_id, old.envoye_le
  ) then
    raise exception 'devis envoyé : seuls sa décision et sa facture changent';
  end if;
  if tg_op = 'UPDATE' and old.statut <> 'brouillon' and new.statut = 'brouillon' then
    raise exception 'devis envoyé : il ne redevient pas un brouillon';
  end if;
  return new;
end;
$$;

-- ---------- De l'auto-entreprise vers la LLC ----------
-- p_abonnements : [{ id, elements: [{ nom, prix, cout }] }], le prix client et le coût par an de chaque élément, déjà dans la
-- devise de la LLC (l'application les calcule comme sur la page Abonnements).
create or replace function public.transferer_vers_llc(p_client uuid, p_devise text, p_taux numeric, p_abonnements jsonb default '[]'::jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_moi uuid := (select auth.uid());
  v_client public.clients;
  v_llc uuid;
  v_nouveau uuid;
  v_prefixe text;
  v_n integer;
  v_r record;
  v_elements jsonb;
  v_devis jsonb := '{}'::jsonb;
  v_abos jsonb := '{}'::jsonb;
  n_devis int := 0;
  n_brouillons int := 0;
  n_bons int := 0;
  n_campagnes int := 0;
  n_projets int := 0;
  n_abonnements int := 0;
begin
  if p_devise not in ('USD', 'EUR') or p_taux is null or p_taux <= 0 then
    raise exception 'devise ou taux invalide';
  end if;
  select * into v_client from public.clients where id = p_client and user_id = v_moi for update;
  if not found then
    raise exception 'client introuvable';
  end if;
  if v_client.en_llc is not null then
    raise exception 'client déjà dans la LLC';
  end if;
  if not exists (select 1 from public.llc where user_id = v_moi) then
    raise exception 'informations de la LLC manquantes';
  end if;

  -- Sa fiche dans la LLC : celle d'un transfert précédent si elle existe encore, sinon une nouvelle. Le numéro fiscal reprend
  -- son NIF s'il en a un.
  select t.llc_client_id into v_llc from public.transferts_clients t join public.llc_clients l on l.id = t.llc_client_id
    where t.client_id = p_client and t.user_id = v_moi order by t.created_at desc limit 1;
  if v_llc is null then
    insert into public.llc_clients (nom, pays, adresse, email, numero_fiscal, devise, paiement)
      values (left(v_client.nom, 160), 'Algérie', left(v_client.adresse, 240), left(v_client.email, 160), left(v_client.nif, 60), p_devise, null)
      returning id into v_llc;
  else
    update public.llc_clients set en_ae = null, devise = p_devise,
      numero_fiscal = case when numero_fiscal = '' then left(v_client.nif, 60) else numero_fiscal end
      where id = v_llc;
  end if;

  -- Ses abonnements, dans la devise de la LLC.
  for v_r in select a.* from public.abonnements a where a.client_id = p_client and a.user_id = v_moi order by a.echeance, a.created_at loop
    insert into public.llc_abonnements (client_id, devise, echeance) values (v_llc, p_devise, v_r.echeance) returning id into v_nouveau;
    v_elements := (select x -> 'elements' from jsonb_array_elements(coalesce(p_abonnements, '[]'::jsonb)) x where x ->> 'id' = v_r.id::text limit 1);
    if v_elements is not null then
      insert into public.llc_abonnement_elements (abonnement_id, nom, prix_an, cout_an, position)
        select v_nouveau, left(e.v ->> 'nom', 160), greatest(round(coalesce((e.v ->> 'prix')::numeric, 0), 2), 0),
          greatest(round(coalesce((e.v ->> 'cout')::numeric, 0), 2), 0), (e.n - 1)::int
        from jsonb_array_elements(v_elements) with ordinality as e(v, n)
        where coalesce(e.v ->> 'nom', '') <> '';
    else
      insert into public.llc_abonnement_elements (abonnement_id, nom, prix_an, cout_an, position)
        select v_nouveau, left(e.nom, 160),
          round(coalesce(e.prix_an, e.cout_an, 0) / case when e.devise = 'USD' then 1 else p_taux end, 2),
          round(coalesce(e.cout_an, 0) / case when e.devise = 'USD' then 1 else p_taux end, 2),
          e.position
        from public.abonnement_elements e where e.abonnement_id = v_r.id;
    end if;
    v_abos := v_abos || jsonb_build_object(v_r.id::text, v_nouveau);
    n_abonnements := n_abonnements + 1;
  end loop;
  delete from public.abonnements where client_id = p_client and user_id = v_moi;

  -- Ses devis non facturés : un brouillon reste un brouillon, les autres prennent un numéro de la série des devis de la LLC.
  for v_r in
    select d.* from public.devis d
    where d.client_id = p_client and d.user_id = v_moi
      and not exists (select 1 from public.factures f where f.devis_id = d.id and f.statut = 'validee')
    order by d.date, d.created_at
  loop
    insert into public.llc_devis (client_id, statut, date, validite, devise, objet, remise_type, remise_valeur)
      values (v_llc, 'brouillon', v_r.date, greatest(coalesce(v_r.valable_jusqu, v_r.date + 30), v_r.date), p_devise, '',
        case v_r.remise_type when 'pct' then 'pct' when 'da' then 'montant' end,
        case when v_r.remise_type = 'da' then round(coalesce(v_r.remise_valeur, 0) / p_taux, 2) when v_r.remise_type = 'pct' then coalesce(v_r.remise_valeur, 0) else 0 end)
      returning id into v_nouveau;
    insert into public.llc_devis_lignes (devis_id, position, designation, detail, quantite, prix)
      select v_nouveau, l.position, left(l.designation, 240), left(l.description, 240), l.quantite, greatest(round(l.net / l.quantite / p_taux, 2), 0)
      from public.devis_lignes l where l.devis_id = v_r.id;
    insert into public.llc_devis_lignes (devis_id, position, designation, detail, quantite, prix)
      select v_nouveau, 1000 + a.position, left(a.nom, 240), 'Per year', 1, greatest(round(coalesce(a.prix_an, 0) / p_taux, 2), 0)
      from public.devis_annuels a where a.devis_id = v_r.id;
    if v_r.statut <> 'brouillon' then
      update public.llc set prochain_devis = prochain_devis + 1 where user_id = v_moi
        returning prefixe_devis, prochain_devis - 1 into v_prefixe, v_n;
      update public.llc_devis set
        statut = case v_r.statut when 'accepte' then 'accepte' when 'refuse' then 'refuse' else 'envoye' end,
        numero = v_prefixe || lpad(v_n::text, 3, '0'),
        envoye_le = coalesce(v_r.envoye_le::timestamptz, now())
      where id = v_nouveau;
    end if;
    v_devis := v_devis || jsonb_build_object(v_r.id::text, v_nouveau);
    n_devis := n_devis + 1;
  end loop;

  -- Ses factures en brouillon : elles prendront leur numéro de la LLC à la validation.
  for v_r in select f.* from public.factures f where f.client_id = p_client and f.user_id = v_moi and f.statut = 'brouillon' order by f.date, f.created_at loop
    insert into public.llc_factures (client_id, date, echeance, devise, paiement, objet, projet_id, remise_type, remise_valeur, refacture)
      values (v_llc, v_r.date, greatest(v_r.echeance, v_r.date), p_devise,
        case v_r.mode_paiement when 'especes' then 'especes' else 'virement' end,
        left(v_r.objet, 240), v_r.projet_id,
        case v_r.remise_type when 'pct' then 'pct' when 'da' then 'montant' end,
        case when v_r.remise_type = 'da' then round(coalesce(v_r.remise_valeur, 0) / p_taux, 2) when v_r.remise_type = 'pct' then coalesce(v_r.remise_valeur, 0) else 0 end,
        (select array_agg((v_abos ->> x::text)::uuid) from unnest(v_r.refacture) x where v_abos ? x::text))
      returning id into v_nouveau;
    insert into public.llc_lignes (facture_id, position, designation, detail, quantite, prix)
      select v_nouveau, l.position, left(l.designation, 240), left(l.description, 240), l.quantite, greatest(round(l.net / l.quantite / p_taux, 2), 0)
      from public.facture_lignes l where l.facture_id = v_r.id;
    if v_r.devis_id is not null and v_devis ? v_r.devis_id::text then
      update public.llc_devis set facture_id = v_nouveau where id = (v_devis ->> v_r.devis_id::text)::uuid;
    end if;
    n_brouillons := n_brouillons + 1;
  end loop;
  delete from public.factures where client_id = p_client and user_id = v_moi and statut = 'brouillon';
  delete from public.devis where id in (select key::uuid from jsonb_each_text(v_devis));

  -- Ses bons de commande sans campagne : ils prennent un numéro de la série PO de la LLC.
  for v_r in
    select b.* from public.budgets b
    where b.client_id = p_client and b.user_id = v_moi and b.genre = 'bc' and b.etat in ('ouvert', 'termine')
      and not exists (select 1 from public.campagnes c where c.budget_id = b.id)
    order by b.date, b.created_at
  loop
    update public.llc set prochain_bc = prochain_bc + 1 where user_id = v_moi
      returning prefixe_bc, prochain_bc - 1 into v_prefixe, v_n;
    insert into public.llc_budgets (client_id, genre, numero, date, devise, budget, commission_pct, part_pct, taux, transaction_pct, etat)
      values (v_llc, 'bc', v_prefixe || lpad(v_n::text, 3, '0'), v_r.date, p_devise, greatest(round(v_r.budget / p_taux, 2), 0.01),
        coalesce(v_r.commission_pct, 0), coalesce(v_r.part_pct, 100),
        case when p_devise = 'USD' then 1 else round(p_taux / coalesce(nullif(v_r.taux, 0), p_taux), 6) end,
        coalesce(v_r.transaction_pct, 0), v_r.etat);
    delete from public.budgets where id = v_r.id;
    n_bons := n_bons + 1;
  end loop;

  -- Ses campagnes Meta attribuées sans bon de commande.
  insert into public.llc_meta_campagnes (meta_campagne_id, client_id)
    select m.meta_campagne_id, v_llc from public.meta_clients m where m.client_id = p_client and m.user_id = v_moi
    on conflict (user_id, meta_campagne_id) do update set client_id = excluded.client_id;
  get diagnostics n_campagnes = row_count;
  delete from public.meta_clients where client_id = p_client and user_id = v_moi;

  -- Ses projets.
  update public.missions set llc_client_id = v_llc where client_id = p_client and user_id = v_moi;
  get diagnostics n_projets = row_count;

  update public.clients set en_llc = v_llc where id = p_client;
  insert into public.transferts_clients (client_id, llc_client_id, sens, taux, detail)
    values (p_client, v_llc, 'vers_llc', p_taux, jsonb_build_object(
      'devise', p_devise, 'devis', n_devis, 'brouillons', n_brouillons, 'bons', n_bons, 'campagnes', n_campagnes, 'projets', n_projets, 'abonnements', n_abonnements));
  return v_llc;
end;
$$;
revoke all on function public.transferer_vers_llc(uuid, text, numeric, jsonb) from public, anon;
grant execute on function public.transferer_vers_llc(uuid, text, numeric, jsonb) to authenticated;

-- ---------- De la LLC vers l'auto-entreprise ----------
-- p_taux : DA pour une unité de la devise du client de la LLC.
create or replace function public.transferer_vers_ae(p_llc uuid, p_taux numeric)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_moi uuid := (select auth.uid());
  v_l public.llc_clients;
  v_ae uuid;
  v_nouveau uuid;
  v_numero text;
  v_r record;
  v_devis jsonb := '{}'::jsonb;
  v_abos jsonb := '{}'::jsonb;
  v_bons int;
  n_devis int := 0;
  n_brouillons int := 0;
  n_bons int := 0;
  n_campagnes int := 0;
  n_projets int := 0;
  n_abonnements int := 0;
begin
  if p_taux is null or p_taux <= 0 then
    raise exception 'taux invalide';
  end if;
  select * into v_l from public.llc_clients where id = p_llc and user_id = v_moi for update;
  if not found then
    raise exception 'client introuvable';
  end if;
  if v_l.en_ae is not null then
    raise exception 'client déjà dans l’auto-entreprise';
  end if;

  -- Sa fiche dans l'auto-entreprise : celle d'un transfert précédent si elle existe encore, sinon une nouvelle. Le NIF reprend
  -- son numéro fiscal s'il en a un.
  -- Une fiche nouvelle part en mode « Bon de commande » si des bons de commande la suivent ; une fiche existante garde son mode,
  -- et ses bons de commande ne partent que si elle est déjà dans ce mode.
  select count(*) into v_bons from public.llc_budgets b
    where b.client_id = p_llc and b.user_id = v_moi and b.genre = 'bc' and not exists (select 1 from public.llc_meta_campagnes m where m.budget_id = b.id);
  select t.client_id into v_ae from public.transferts_clients t join public.clients c on c.id = t.client_id
    where t.llc_client_id = p_llc and t.user_id = v_moi order by t.created_at desc limit 1;
  if v_ae is null and v_bons > 0 then
    insert into public.clients (type, nom, nif, adresse, email, budget_ads) values ('pro', v_l.nom, v_l.numero_fiscal, v_l.adresse, v_l.email, 'bc') returning id into v_ae;
  elsif v_ae is null then
    insert into public.clients (type, nom, nif, adresse, email) values ('pro', v_l.nom, v_l.numero_fiscal, v_l.adresse, v_l.email) returning id into v_ae;
  else
    update public.clients set en_llc = null, nif = case when nif = '' then v_l.numero_fiscal else nif end where id = v_ae;
  end if;

  -- Ses abonnements : les dollars restent en dollars, les euros passent en dinars.
  for v_r in select a.* from public.llc_abonnements a where a.client_id = p_llc and a.user_id = v_moi order by a.echeance, a.created_at loop
    insert into public.abonnements (client_id, echeance) values (v_ae, v_r.echeance) returning id into v_nouveau;
    insert into public.abonnement_elements (abonnement_id, nom, prix_an, cout_an, position, devise)
      select v_nouveau, e.nom,
        case when v_r.devise = 'USD' then e.prix_an else round(e.prix_an * p_taux) end,
        case when v_r.devise = 'USD' then e.cout_an else round(e.cout_an * p_taux) end,
        e.position, case when v_r.devise = 'USD' then 'USD' else 'DZD' end
      from public.llc_abonnement_elements e where e.abonnement_id = v_r.id;
    v_abos := v_abos || jsonb_build_object(v_r.id::text, v_nouveau);
    n_abonnements := n_abonnements + 1;
  end loop;
  delete from public.llc_abonnements where client_id = p_llc and user_id = v_moi;

  -- Ses devis non facturés (ou dont la facture est un brouillon qui part aussi), avec les numéros de l'auto-entreprise.
  for v_r in
    select d.* from public.llc_devis d
    where d.client_id = p_llc and d.user_id = v_moi
      and (d.facture_id is null or exists (select 1 from public.llc_factures f where f.id = d.facture_id and f.statut = 'brouillon'))
    order by d.date, d.created_at
  loop
    v_numero := public.prendre_numero('devis');
    insert into public.devis (numero, client_id, date, valable_jusqu, statut, envoye_le, repondu_le, remise_type, remise_valeur)
      values (v_numero, v_ae, v_r.date, v_r.validite,
        case v_r.statut when 'envoye' then 'envoye' when 'accepte' then 'accepte' when 'refuse' then 'refuse' else 'brouillon' end,
        case when v_r.statut <> 'brouillon' then coalesce(v_r.envoye_le::date, v_r.date) end,
        case when v_r.statut in ('accepte', 'refuse') then current_date end,
        case v_r.remise_type when 'pct' then 'pct' when 'montant' then 'da' end,
        case when v_r.remise_type = 'montant' then round(v_r.remise_valeur * p_taux) when v_r.remise_type = 'pct' then v_r.remise_valeur else 0 end)
      returning id into v_nouveau;
    insert into public.devis_lignes (devis_id, designation, description, quantite, unite, prix_unitaire, brut, remise, net, position)
      select v_nouveau, l.designation, l.detail, l.quantite, '', round(l.prix * p_taux)::integer,
        round(l.quantite * round(l.prix * p_taux))::integer, 0, round(l.quantite * round(l.prix * p_taux))::integer, l.position
      from public.llc_devis_lignes l where l.devis_id = v_r.id;
    v_devis := v_devis || jsonb_build_object(v_r.id::text, v_nouveau);
    n_devis := n_devis + 1;
  end loop;

  -- Ses factures en brouillon : elles prendront leur numéro de l'auto-entreprise à la validation.
  for v_r in select f.* from public.llc_factures f where f.client_id = p_llc and f.user_id = v_moi and f.statut = 'brouillon' order by f.date, f.created_at loop
    insert into public.factures (client_id, statut, date, echeance, objet, mode_paiement, projet_id, remise_type, remise_valeur, refacture, devis_id)
      values (v_ae, 'brouillon', v_r.date, v_r.echeance, v_r.objet,
        case v_r.paiement when 'especes' then 'especes' else 'virement' end, v_r.projet_id,
        case v_r.remise_type when 'pct' then 'pct' when 'montant' then 'da' end,
        case when v_r.remise_type = 'montant' then round(v_r.remise_valeur * p_taux) when v_r.remise_type = 'pct' then v_r.remise_valeur else 0 end,
        (select array_agg((v_abos ->> x::text)::uuid) from unnest(v_r.refacture) x where v_abos ? x::text),
        (select (v_devis ->> d.id::text)::uuid from public.llc_devis d where d.facture_id = v_r.id and v_devis ? d.id::text limit 1))
      returning id into v_nouveau;
    insert into public.facture_lignes (facture_id, designation, description, quantite, unite, prix_unitaire, brut, remise, net, position)
      select v_nouveau, l.designation, l.detail, l.quantite, '', round(l.prix * p_taux)::integer,
        round(l.quantite * round(l.prix * p_taux))::integer, 0, round(l.quantite * round(l.prix * p_taux))::integer, l.position
      from public.llc_lignes l where l.facture_id = v_r.id;
    n_brouillons := n_brouillons + 1;
  end loop;
  perform set_config('rubis.transfert', 'on', true);
  delete from public.llc_devis where id in (select key::uuid from jsonb_each_text(v_devis));
  delete from public.llc_factures where client_id = p_llc and user_id = v_moi and statut = 'brouillon';
  perform set_config('rubis.transfert', '', true);

  -- Ses bons de commande sans campagne rattachée, avec les numéros de l'auto-entreprise (si la fiche est en mode « Bon de commande »).
  for v_r in
    select b.* from public.llc_budgets b
    where b.client_id = p_llc and b.user_id = v_moi and b.genre = 'bc'
      and not exists (select 1 from public.llc_meta_campagnes m where m.budget_id = b.id)
      and exists (select 1 from public.clients c where c.id = v_ae and c.budget_ads = 'bc')
    order by b.date, b.created_at
  loop
    v_numero := public.prendre_numero('bc');
    insert into public.budgets (client_id, genre, numero, date, budget, commission_pct, part_pct, taux, transaction_pct, etat)
      values (v_ae, 'bc', v_numero, v_r.date, greatest(round(v_r.budget * p_taux), 1)::integer, v_r.commission_pct, v_r.part_pct,
        round(case when v_r.devise = 'USD' then p_taux else p_taux / v_r.taux end, 2), v_r.transaction_pct, 'ouvert')
      returning id into v_nouveau;
    if v_r.etat = 'termine' then
      update public.budgets set etat = 'termine', termine_le = current_date where id = v_nouveau;
    end if;
    delete from public.llc_budgets where id = v_r.id;
    n_bons := n_bons + 1;
  end loop;

  -- Ses campagnes Meta attribuées sans budget.
  insert into public.meta_clients (meta_campagne_id, client_id)
    select m.meta_campagne_id, v_ae from public.llc_meta_campagnes m where m.client_id = p_llc and m.user_id = v_moi and m.budget_id is null
    on conflict (user_id, meta_campagne_id) do update set client_id = excluded.client_id;
  get diagnostics n_campagnes = row_count;
  delete from public.llc_meta_campagnes where client_id = p_llc and user_id = v_moi and budget_id is null;

  -- Ses projets reviennent.
  update public.missions set llc_client_id = null where llc_client_id = p_llc and user_id = v_moi;
  get diagnostics n_projets = row_count;

  update public.llc_clients set en_ae = v_ae where id = p_llc;
  insert into public.transferts_clients (client_id, llc_client_id, sens, taux, detail)
    values (v_ae, p_llc, 'vers_ae', p_taux, jsonb_build_object(
      'devise', v_l.devise, 'devis', n_devis, 'brouillons', n_brouillons, 'bons', n_bons, 'campagnes', n_campagnes, 'projets', n_projets, 'abonnements', n_abonnements));
  return v_ae;
end;
$$;
revoke all on function public.transferer_vers_ae(uuid, numeric) from public, anon;
grant execute on function public.transferer_vers_ae(uuid, numeric) to authenticated;

commit;
