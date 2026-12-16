-- Attribution en lot (ligne 10, maquette validée le 15/12/2026) : « Créer le bon de commande 202523409 ».
-- Un bon de commande peut naître avec le numéro du client, lu dans le nom de ses campagnes : c'est par ce numéro que
-- Rubis retrouve ensuite ses campagnes. Sans numéro donné, il prend le suivant de ma série, comme avant.
-- Un bon créé par un client dans son espace garde toujours ma série.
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
    -- Le numéro du client, s'il est donné ; sinon le suivant de ma série.
    new.numero := nullif(btrim(coalesce(new.numero, '')), '');
    if new.numero is null then
      new.numero := public.prendre_numero('bc');
    elsif length(new.numero) > 40 or new.numero !~ '^[[:alnum:]][[:alnum:] ._/-]*$' then
      raise exception 'Ce numéro de bon de commande est illisible';
    end if;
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

-- Créer un budget, avec ou sans numéro donné. L'ancienne écriture (sans numéro) continue de marcher.
drop function public.creer_budget(uuid, uuid, integer, numeric, numeric, numeric, numeric);
create function public.creer_budget(
  p_client uuid, p_facture uuid, p_budget integer, p_commission numeric, p_part numeric, p_taux numeric, p_transaction numeric, p_numero text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  insert into public.budgets (client_id, genre, facture_id, budget, commission_pct, part_pct, taux, transaction_pct, numero)
  values (p_client, case when p_facture is null then 'bc' else 'avance' end, p_facture, p_budget, p_commission, p_part, p_taux, p_transaction, case when p_facture is null then p_numero end)
  returning id;
$$;

revoke execute on function public.creer_budget(uuid, uuid, integer, numeric, numeric, numeric, numeric, text) from public, anon;
grant execute on function public.creer_budget(uuid, uuid, integer, numeric, numeric, numeric, numeric, text) to authenticated;
