-- Budget payé d'avance : la facture d'avance peut aussi porter d'autres prestations, et un devis peut être payé en plusieurs
-- factures (ses tranches), parfois au nom d'une autre société du même groupe.
-- Ahmad, le 17/12/2026 : le devis 202523412 du groupe Benzamia est payé par FAC 2026-005 (INNOVIM) et FAC 2026-006
-- (BENZAMIA PROMOTION), 1 865 000 DA en tout, dont 1 400 000 DA de budget pub et 350 000 DA de commission.
-- Avant : le budget et sa commission devaient faire exactement le total d'une seule facture, donc aucun budget ne s'ouvrait.
-- Maintenant : le budget s'ouvre sur une facture payée du client ; avec elle comptent les autres factures payées du même
-- devis ; le budget et sa commission doivent tenir dans leur total. Un devis n'ouvre qu'un budget.
-- Le budget prend la date de sa facture (07/06/2026 pour celui de juin), et plus le jour où je l'ouvre.

-- Les factures qui paient ensemble un budget d'avance : la facture choisie, et les autres factures du même devis qui sont
-- validées et payées, sans avoir, et que rien n'a remplacées.
create or replace function public.factures_de_l_avance(p_facture uuid)
returns table (id uuid, numero text, client_id uuid, total integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select v.id, v.numero, v.client_id, v.total
  from public.factures_vue v
  join public.factures f on f.id = v.id
  where f.remplacee_par is null and v.statut = 'validee' and v.reste <= 0 and v.avoir = 0 and v.total > 0
    and (v.id = p_facture
      or (v.devis_id is not null and v.devis_id = (select x.devis_id from public.factures x where x.id = p_facture)));
$$;
revoke execute on function public.factures_de_l_avance(uuid) from public, anon;
grant execute on function public.factures_de_l_avance(uuid) to authenticated, service_role;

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
    select f.client_id, f.statut, f.total, f.reste, f.avoir, f.devis_id, f.date into v_facture from public.factures_vue f where f.id = new.facture_id;
    if not found or v_facture.client_id <> new.client_id then
      raise exception 'Cette facture n’est pas celle de ce client';
    end if;
    if v_facture.statut <> 'validee' or v_facture.reste > 0 or v_facture.avoir > 0 then
      raise exception 'La facture d’avance doit être validée et payée, sans avoir';
    end if;
    -- Un devis n'ouvre qu'un budget : ses autres factures comptent déjà dans celui-là.
    if v_facture.devis_id is not null and exists (
      select 1 from public.budgets b join public.factures x on x.id = b.facture_id where x.devis_id = v_facture.devis_id
    ) then
      raise exception 'Ce devis a déjà son budget payé d’avance';
    end if;
    -- Le budget et sa commission tiennent dans ce que le client a payé : cette facture, et les autres factures payées du
    -- même devis. Le reste du total, ce sont les autres prestations de ces factures.
    if (select coalesce(sum(a.total), 0) from public.factures_de_l_avance(new.facture_id) a) < new.budget + round(new.budget * new.commission_pct / 100) then
      raise exception 'Le budget et sa commission dépassent le total payé de la facture';
    end if;
    -- Le budget porte le numéro de sa facture : il en porte aussi la date, même ouvert plus tard.
    new.date := v_facture.date;
  end if;
  return new;
end;
$$;
