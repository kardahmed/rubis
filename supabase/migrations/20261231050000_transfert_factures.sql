-- Transférer une facture émise entre l'auto-entreprise et la LLC (spec B, lot 2, 31/12/2026). Elle garde son émetteur : un
-- avoir l'annule là où elle est née, puis une nouvelle facture du même montant naît dans l'entité d'arrivée, avec sa numérotation,
-- et les deux se répondent. Ses encaissements suivent la nouvelle facture. Les chiffres de chaque entité se recalculent seuls.
-- La LLC a désormais ses avoirs (credit notes), avec leur propre série (CN 2026-001…), comme ceux de l'auto-entreprise.
begin;

alter table public.llc add column if not exists prefixe_avoir text not null default ('CN ' || to_char(now(), 'YYYY') || '-');
alter table public.llc add column if not exists prochain_avoir integer not null default 1;
alter table public.llc drop constraint if exists llc_prefixe_avoir_check;
alter table public.llc add constraint llc_prefixe_avoir_check check (char_length(prefixe_avoir) between 1 and 20);
alter table public.llc drop constraint if exists llc_prochain_avoir_check;
alter table public.llc add constraint llc_prochain_avoir_check check (prochain_avoir between 1 and 999999);

-- Le total d'une facture de la LLC, remise ôtée.
create or replace function public.llc_total_facture(p_id uuid)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select greatest(s.sous - case f.remise_type
      when 'pct' then round(s.sous * least(f.remise_valeur, 100) / 100, 2)
      when 'montant' then least(f.remise_valeur, s.sous)
      else 0 end, 0)
  from public.llc_factures f
  cross join lateral (select coalesce(sum(round(l.quantite * l.prix, 2)), 0) as sous from public.llc_lignes l where l.facture_id = f.id) s
  where f.id = p_id;
$$;
revoke all on function public.llc_total_facture(uuid) from public, anon;
grant execute on function public.llc_total_facture(uuid) to authenticated;

-- Les avoirs de la LLC : sur une facture validée, au plus ce qui reste à payer. Ni modification ni suppression.
create table if not exists public.llc_avoirs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  facture_id uuid not null references public.llc_factures (id) on delete restrict,
  numero text not null default '' check (char_length(numero) <= 40),
  date date not null default current_date,
  montant numeric(14, 2) not null check (montant > 0),
  motif text not null default '' check (char_length(motif) <= 240),
  created_at timestamptz not null default now()
);
create unique index if not exists llc_avoirs_numero on public.llc_avoirs (user_id, numero);
create index if not exists llc_avoirs_facture on public.llc_avoirs (facture_id);
alter table public.llc_avoirs enable row level security;
drop policy if exists "lecture" on public.llc_avoirs;
create policy "lecture" on public.llc_avoirs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "creation" on public.llc_avoirs;
create policy "creation" on public.llc_avoirs for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_avoirs;
create policy "sauf_clients" on public.llc_avoirs as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_avoirs from anon, authenticated;
grant select, insert on table public.llc_avoirs to authenticated;

create or replace function public.llc_avoirs_verifier()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_statut text;
  v_total numeric;
  v_paye numeric;
  v_avoirs numeric;
  v_prefixe text;
  v_n integer;
begin
  select statut into v_statut from public.llc_factures where id = new.facture_id and user_id = new.user_id for update;
  if v_statut is null then
    raise exception 'facture introuvable';
  end if;
  if v_statut <> 'validee' then
    raise exception 'un avoir se fait sur une facture validée';
  end if;
  v_total := public.llc_total_facture(new.facture_id);
  select coalesce(sum(montant), 0) into v_paye from public.llc_paiements where facture_id = new.facture_id;
  select coalesce(sum(montant), 0) into v_avoirs from public.llc_avoirs where facture_id = new.facture_id;
  if new.montant is null or new.montant <= 0 then
    raise exception 'montant de l’avoir invalide';
  end if;
  if new.montant > v_total - v_paye - v_avoirs then
    raise exception 'l’avoir dépasse ce qui reste à payer';
  end if;
  update public.llc set prochain_avoir = prochain_avoir + 1 where user_id = new.user_id
    returning prefixe_avoir, prochain_avoir - 1 into v_prefixe, v_n;
  if v_n is null then
    raise exception 'informations de la LLC manquantes';
  end if;
  new.numero := v_prefixe || lpad(v_n::text, 3, '0');
  new.motif := left(coalesce(new.motif, ''), 240);
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists llc_avoirs_controle on public.llc_avoirs;
create trigger llc_avoirs_controle before insert on public.llc_avoirs
  for each row execute function public.llc_avoirs_verifier();

-- Les deux factures se répondent : celle qui part dit où elle est allée, celle qui arrive dit d'où elle vient.
alter table public.factures add column if not exists vers_llc uuid references public.llc_factures (id) on delete set null;
alter table public.factures add column if not exists de_llc uuid references public.llc_factures (id) on delete set null;
alter table public.llc_factures add column if not exists vers_ae uuid references public.factures (id) on delete set null;
alter table public.llc_factures add column if not exists de_ae uuid references public.factures (id) on delete set null;

-- ---------- Une facture de l'auto-entreprise vers la LLC ----------
-- p_taux : DA pour une unité de la devise du client dans la LLC ; p_compte : le compte de la LLC qui reçoit ses encaissements.
create or replace function public.transferer_facture_vers_llc(p_facture uuid, p_taux numeric, p_compte uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_moi uuid := (select auth.uid());
  v_f public.factures;
  v_llc uuid;
  v_devise text;
  v_nouveau uuid;
  v_numero text;
  v_total numeric;
  v_cumul numeric := 0;
  v_m numeric;
  v_total_ae integer;
  v_p record;
begin
  if p_taux is null or p_taux <= 0 then
    raise exception 'taux invalide';
  end if;
  select * into v_f from public.factures where id = p_facture and user_id = v_moi for update;
  if not found then
    raise exception 'facture introuvable';
  end if;
  if v_f.statut <> 'validee' then
    raise exception 'seule une facture émise se transfère';
  end if;
  if v_f.remplacee_par is not null or v_f.vers_llc is not null then
    raise exception 'facture déjà remplacée';
  end if;
  if exists (select 1 from public.avoirs a where a.facture_id = p_facture) then
    raise exception 'facture avec un avoir';
  end if;
  if exists (select 1 from public.budgets b where b.facture_id = p_facture) then
    raise exception 'facture liée à un budget payé d’avance';
  end if;
  select c.en_llc into v_llc from public.clients c where c.id = v_f.client_id;
  if v_llc is null then
    raise exception 'client pas dans la LLC';
  end if;
  select devise into v_devise from public.llc_clients where id = v_llc;
  if exists (select 1 from public.paiements p where p.facture_id = p_facture and p.cheque_statut is distinct from 'rejete')
    and (p_compte is null or not exists (select 1 from public.llc_comptes c where c.id = p_compte and c.user_id = v_moi and c.devise = v_devise)) then
    raise exception 'compte de la LLC à choisir';
  end if;

  insert into public.llc_factures (client_id, date, echeance, devise, paiement, objet, projet_id, remise_type, remise_valeur, de_ae)
    values (v_llc, current_date, current_date + greatest(v_f.echeance - v_f.date, 0), v_devise,
      case v_f.mode_paiement when 'especes' then 'especes' else 'virement' end, left(v_f.objet, 240), v_f.projet_id,
      case v_f.remise_type when 'pct' then 'pct' when 'da' then 'montant' end,
      case when v_f.remise_type = 'da' then round(coalesce(v_f.remise_valeur, 0) / p_taux, 2) when v_f.remise_type = 'pct' then coalesce(v_f.remise_valeur, 0) else 0 end,
      p_facture)
    returning id into v_nouveau;
  insert into public.llc_lignes (facture_id, position, designation, detail, quantite, prix)
    select v_nouveau, l.position, left(l.designation, 240), left(l.description, 240), l.quantite, greatest(round(l.net / l.quantite / p_taux, 2), 0)
    from public.facture_lignes l where l.facture_id = p_facture;
  v_numero := public.llc_valider_facture(v_nouveau);

  -- Ses encaissements (sauf les chèques rejetés) suivent la nouvelle facture, au même taux, sans dépasser son total.
  v_total := public.llc_total_facture(v_nouveau);
  for v_p in select p.* from public.paiements p where p.facture_id = p_facture and p.cheque_statut is distinct from 'rejete' order by p.date, p.created_at loop
    v_m := least(round(v_p.montant / p_taux, 2), v_total - v_cumul);
    if v_m > 0 then
      insert into public.llc_paiements (facture_id, compte_id, mode, date, montant, frais, cheque_numero, cheque_banque, justificatif)
        values (v_nouveau, p_compte, case v_p.mode when 'cheque' then 'cheque' when 'especes' then 'especes' else 'virement' end, v_p.date, v_m, 0,
          case when v_p.mode = 'cheque' then left(v_p.cheque_numero, 40) else '' end,
          case when v_p.mode = 'cheque' then left(v_p.cheque_banque, 80) else '' end,
          left(v_p.justificatif, 300));
      v_cumul := v_cumul + v_m;
    end if;
    delete from public.paiements where id = v_p.id;
  end loop;

  -- L'avoir annule la facture de l'auto-entreprise : elle ne compte plus dans son chiffre d'affaires.
  select total into v_total_ae from public.factures_vue where id = p_facture;
  if coalesce(v_total_ae, 0) > 0 then
    insert into public.avoirs (facture_id, numero, date, montant, motif)
      values (p_facture, '', current_date, v_total_ae, 'Transférée vers la LLC : ' || v_numero);
  end if;
  update public.factures set vers_llc = v_nouveau where id = p_facture;
  return v_nouveau;
end;
$$;
revoke all on function public.transferer_facture_vers_llc(uuid, numeric, uuid) from public, anon;
grant execute on function public.transferer_facture_vers_llc(uuid, numeric, uuid) to authenticated;

-- ---------- Une facture de la LLC vers l'auto-entreprise ----------
-- p_taux : DA pour une unité de la devise de la facture ; p_compte : le compte de l'auto-entreprise qui reçoit ses encaissements.
create or replace function public.transferer_facture_vers_ae(p_facture uuid, p_taux numeric, p_compte uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_moi uuid := (select auth.uid());
  v_f public.llc_factures;
  v_ae uuid;
  v_nouveau uuid;
  v_numero text;
  v_total numeric;
  v_total_ae integer;
  v_cumul integer := 0;
  v_m integer;
  v_p record;
begin
  if p_taux is null or p_taux <= 0 then
    raise exception 'taux invalide';
  end if;
  select * into v_f from public.llc_factures where id = p_facture and user_id = v_moi for update;
  if not found then
    raise exception 'facture introuvable';
  end if;
  if v_f.statut <> 'validee' then
    raise exception 'seule une facture émise se transfère';
  end if;
  if v_f.vers_ae is not null then
    raise exception 'facture déjà remplacée';
  end if;
  if exists (select 1 from public.llc_avoirs a where a.facture_id = p_facture) then
    raise exception 'facture avec un avoir';
  end if;
  if exists (select 1 from public.llc_budgets b where b.facture_id = p_facture) then
    raise exception 'facture liée à un budget payé d’avance';
  end if;
  select l.en_ae into v_ae from public.llc_clients l where l.id = v_f.client_id;
  if v_ae is null then
    raise exception 'client pas dans l’auto-entreprise';
  end if;
  if p_compte is not null and not exists (select 1 from public.comptes c where c.id = p_compte and c.user_id = v_moi) then
    raise exception 'compte introuvable';
  end if;

  insert into public.factures (client_id, statut, date, echeance, objet, mode_paiement, projet_id, remise_type, remise_valeur, de_llc)
    values (v_ae, 'brouillon', current_date, current_date + greatest(v_f.echeance - v_f.date, 0), v_f.objet,
      case v_f.paiement when 'especes' then 'especes' else 'virement' end, v_f.projet_id,
      case v_f.remise_type when 'pct' then 'pct' when 'montant' then 'da' end,
      case when v_f.remise_type = 'montant' then round(v_f.remise_valeur * p_taux) when v_f.remise_type = 'pct' then v_f.remise_valeur else 0 end,
      p_facture)
    returning id into v_nouveau;
  insert into public.facture_lignes (facture_id, designation, description, quantite, unite, prix_unitaire, brut, remise, net, position)
    select v_nouveau, l.designation, l.detail, l.quantite, '', round(l.prix * p_taux)::integer,
      round(l.quantite * round(l.prix * p_taux))::integer, 0, round(l.quantite * round(l.prix * p_taux))::integer, l.position
    from public.llc_lignes l where l.facture_id = p_facture;
  v_numero := public.valider_facture(v_nouveau);

  -- Ses encaissements suivent la nouvelle facture, en dinars au même taux, sans dépasser son total.
  select total into v_total_ae from public.factures_vue where id = v_nouveau;
  for v_p in select p.* from public.llc_paiements p where p.facture_id = p_facture order by p.date, p.created_at loop
    v_m := least(round(v_p.montant * p_taux)::integer, coalesce(v_total_ae, 0) - v_cumul);
    if v_m > 0 then
      insert into public.paiements (facture_id, date, libelle, mode, montant, compte_id, cheque_numero, cheque_banque, justificatif, cheque_statut, encaisse_date)
        values (v_nouveau, v_p.date, 'Transféré de la LLC', case v_p.mode when 'cheque' then 'cheque' when 'especes' then 'especes' else 'virement' end,
          v_m, p_compte,
          case when v_p.mode = 'cheque' then v_p.cheque_numero else '' end,
          case when v_p.mode = 'cheque' then v_p.cheque_banque else '' end,
          v_p.justificatif,
          case when v_p.mode = 'cheque' then 'encaisse' end,
          case when v_p.mode = 'cheque' then v_p.date end);
      v_cumul := v_cumul + v_m;
    end if;
  end loop;
  delete from public.llc_paiements where facture_id = p_facture;

  -- L'avoir de la LLC annule la facture de la LLC.
  v_total := public.llc_total_facture(p_facture);
  if v_total > 0 then
    insert into public.llc_avoirs (facture_id, date, montant, motif)
      values (p_facture, current_date, v_total, 'Transferred to the sole proprietorship: ' || v_numero);
  end if;
  update public.llc_factures set vers_ae = v_nouveau where id = p_facture;
  return v_nouveau;
end;
$$;
revoke all on function public.transferer_facture_vers_ae(uuid, numeric, uuid) from public, anon;
grant execute on function public.transferer_facture_vers_ae(uuid, numeric, uuid) to authenticated;

commit;
