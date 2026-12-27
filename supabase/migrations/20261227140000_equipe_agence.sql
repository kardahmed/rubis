-- Une équipe dans l'espace d'une agence (maquette validée le 27/12/2026, pour toutes les agences ; d'abord Meta Frame).
-- Le propriétaire reste le compte de l'espace : il voit tout. Ses project managers ont chacun leur compte : un project manager
-- ne voit que les clients qui lui sont confiés, fait leurs bons de commande et peut ajouter un client (confié à lui).
-- Devis, factures, paiements et abonnements restent au propriétaire. Un client a un seul project manager ; sans project
-- manager, il est au propriétaire (un project manager qui part rend ses clients). L'équipe se gère par le propriétaire et
-- par moi. Chaque bon de commande garde le nom de qui l'a fait dans l'espace.
begin;

-- 1. Les project managers d'une agence.
create table if not exists public.espace_membres (
  id uuid primary key default gen_random_uuid(),
  -- L'espace de l'agence (son propriétaire doit avoir été invité).
  agence_id uuid not null references public.espaces (client_id) on delete cascade,
  -- Moi : le propriétaire de la fiche de l'agence.
  gerant uuid not null references auth.users (id) on delete cascade,
  -- Le compte du project manager, créé à l'invitation.
  user_id uuid not null unique references auth.users (id) on delete cascade,
  nom text not null check (btrim(nom) <> '' and length(nom) <= 120),
  email text not null check (email <> '' and length(email) <= 254),
  -- Lien d'invitation : l'empreinte de son jeton (jamais le jeton), et jusqu'à quand il marche.
  jeton text unique,
  jeton_jusqua timestamptz,
  invite_le timestamptz not null default now(),
  connecte_le timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists espace_membres_agence on public.espace_membres (agence_id);

alter table public.espace_membres enable row level security;
drop policy if exists "gerant" on public.espace_membres;
create policy "gerant" on public.espace_membres for all to authenticated
  using (gerant = (select auth.uid()) and not (select public.est_client()))
  with check (
    gerant = (select auth.uid()) and not (select public.est_client())
    and exists (select 1 from public.clients c where c.id = agence_id and c.user_id = (select auth.uid()) and c.type = 'agence')
  );
revoke all on table public.espace_membres from anon, authenticated;
grant select, insert, update, delete on table public.espace_membres to authenticated;

-- 2. Le project manager de chaque client d'une agence (vide : le propriétaire).
alter table public.clients add column if not exists pm_id uuid references public.espace_membres (id) on delete set null;
create index if not exists clients_pm on public.clients (pm_id) where pm_id is not null;

-- Le project manager d'un client est dans l'équipe de son agence ; un client qui change d'agence revient au propriétaire.
create or replace function public.clients_pm_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.agence_id is distinct from old.agence_id and new.pm_id is not distinct from old.pm_id then
    new.pm_id := null;
  end if;
  if new.pm_id is not null and not exists (
    select 1 from public.espace_membres m where m.id = new.pm_id and m.agence_id = new.agence_id
  ) then
    raise exception 'Ce project manager n’est pas dans l’équipe de cette agence';
  end if;
  return new;
end;
$$;
drop trigger if exists clients_pm_verifie on public.clients;
create trigger clients_pm_verifie
  before insert or update of pm_id, agence_id on public.clients
  for each row execute function public.clients_pm_verifier();
revoke execute on function public.clients_pm_verifier() from public, anon, authenticated;

-- 3. Qui a fait un bon de commande dans l'espace : le nom du project manager ou du propriétaire.
alter table public.budgets add column if not exists fait_par text not null default '';

-- 4. Qui est connecté dans l'espace : le propriétaire (sans membre) ou un project manager de l'agence.
create or replace function public.espace_qui()
returns table (client_id uuid, membre_id uuid, membre_nom text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.client_id, null::uuid, null::text from public.espaces e where e.user_id = (select auth.uid())
  union all
  select m.agence_id, m.id, m.nom from public.espace_membres m where m.user_id = (select auth.uid());
$$;
revoke execute on function public.espace_qui() from public, anon, authenticated;

-- 5. Un client de l'agence, si la personne connectée y a droit : le propriétaire, tous ; un project manager, les siens.
create or replace function public.espace_client_agence(p_client uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.espace_qui() q
  join public.clients c on c.agence_id = q.client_id
  where c.id = p_client and (q.membre_id is null or c.pm_id = q.membre_id);
$$;
revoke execute on function public.espace_client_agence(uuid) from public, anon, authenticated;

-- 6. L'espace de la personne connectée, avec le project manager quand c'en est un.
create or replace function public.espace_moi()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.espace_moi_de(q.client_id)
    || jsonb_build_object('membre', case when q.membre_id is null then null else jsonb_build_object('id', q.membre_id, 'nom', q.membre_nom) end)
  from (select * from public.espace_qui() limit 1) q;
$$;

-- 7. Les clients de l'agence (un project manager : les siens), chacun avec son project manager.
create or replace function public.espace_agence_clients()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with q as (select * from public.espace_qui() limit 1),
  ag as (
    select a.id from q join public.clients a on a.id = q.client_id
    where a.type = 'agence'
  ),
  cl as (
    select c.* from public.clients c join ag on c.agence_id = ag.id cross join q
    where q.membre_id is null or c.pm_id = q.membre_id
  ),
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
    'dispo', (select sum(conso.budget - conso.consomme) from conso where conso.client_id = c.id and conso.etat = 'ouvert'),
    'pm_id', c.pm_id,
    'pm_nom', (select m.nom from public.espace_membres m where m.id = c.pm_id)
  ) order by c.nom), '[]'::jsonb)
  from cl c;
$$;

-- 8. Ajouter un client : le propriétaire ou un project manager (le client lui est alors confié).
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
  select a.id, a.user_id, a.budget_ads, a.gestion, a.gestion_pct, a.voit_adsets, a.plateformes, a.indicateurs_caches, q.membre_id into v_agence
    from (select * from public.espace_qui() limit 1) q join public.clients a on a.id = q.client_id
    where a.type = 'agence';
  if not found then
    raise exception 'Votre espace n’ajoute pas de client';
  end if;
  if coalesce(btrim(p_nom), '') = '' then
    raise exception 'Indiquez le nom du client';
  end if;
  if (select count(*) from public.clients c where c.agence_id = v_agence.id) >= 300 then
    raise exception 'Vous avez déjà beaucoup de clients : écrivez à votre agence';
  end if;
  insert into public.clients (user_id, type, nom, agence_id, ajoute_par_agence, budget_ads, gestion, gestion_pct, voit_adsets, plateformes, indicateurs_caches, pm_id)
    values (v_agence.user_id, 'pro', left(regexp_replace(btrim(p_nom), '\s+', ' ', 'g'), 160), v_agence.id, true,
      v_agence.budget_ads, v_agence.gestion, v_agence.gestion_pct, v_agence.voit_adsets, v_agence.plateformes, v_agence.indicateurs_caches, v_agence.membre_id)
    returning id into v_id;
  return v_id;
end;
$$;

-- 9. Les demandes et les plans de l'agence : un project manager, ceux de ses clients.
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
  from (select * from public.espace_qui() limit 1) q
  join public.clients c on c.agence_id = q.client_id and (q.membre_id is null or c.pm_id = q.membre_id)
  join public.demandes d on d.client_id = c.id
  left join public.campagnes k on k.id = d.campagne_id;
$$;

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
  join (select * from public.espace_qui() limit 1) q on c.agence_id = q.client_id and (q.membre_id is null or c.pm_id = q.membre_id);
$$;

-- 10. Les notifications : le propriétaire, toutes ; un project manager, celles de ses clients (ni devis, ni factures, ni
-- paiements, qui ne portent pas de client de l'agence).
create or replace function public.espace_notifications()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by x.le desc), '[]'::jsonb)
  from (
    select n.id, n.titre, n.detail, n.lien, n.lue_le is null as nouvelle, n.created_at as le, c.nom as client
    from public.notifications n
    join (select * from public.espace_qui() limit 1) q on q.client_id = n.agence_id
    left join public.clients c on c.id = n.client_id
    where q.membre_id is null or (c.pm_id = q.membre_id and c.agence_id = q.client_id)
    order by n.created_at desc
    limit 200
  ) x;
$$;

create or replace function public.espace_notifications_non_lues()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.notifications n
  join (select * from public.espace_qui() limit 1) q on q.client_id = n.agence_id
  left join public.clients c on c.id = n.client_id
  where n.lue_le is null and (q.membre_id is null or (c.pm_id = q.membre_id and c.agence_id = q.client_id));
$$;

create or replace function public.espace_notification_lue(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lien text;
  v_client uuid;
  v_membre uuid;
begin
  select q.client_id, q.membre_id into v_client, v_membre from public.espace_qui() q limit 1;
  if v_client is null then
    return '/espace/notifications';
  end if;
  if p_id is null then
    update public.notifications n set lue_le = now()
    where n.agence_id = v_client and n.lue_le is null
      and (v_membre is null or exists (select 1 from public.clients c where c.id = n.client_id and c.agence_id = v_client and c.pm_id = v_membre));
    return '/espace/notifications';
  end if;
  update public.notifications n set lue_le = coalesce(n.lue_le, now())
  where n.id = p_id and n.agence_id = v_client
    and (v_membre is null or exists (select 1 from public.clients c where c.id = n.client_id and c.agence_id = v_client and c.pm_id = v_membre))
  returning n.lien into v_lien;
  return coalesce(v_lien, '/espace/notifications');
end;
$$;

-- 11. Un bon de commande fait dans l'espace : un project manager, pour un de ses clients ; il garde le nom de qui l'a fait.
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
    select q.client_id, q.membre_id, q.membre_nom, e.gerant into v_espace
      from (select * from public.espace_qui() limit 1) q join public.espaces e on e.client_id = q.client_id;
    -- Le client lui-même, ou, pour une agence, un de ses clients (un project manager : un des siens, jamais l'agence).
    if not found
      or (v_espace.membre_id is not null and v_espace.client_id = new.client_id)
      or (v_espace.client_id <> new.client_id
        and not exists (select 1 from public.clients c where c.id = new.client_id and c.agence_id = v_espace.client_id
          and (v_espace.membre_id is null or c.pm_id = v_espace.membre_id))) then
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
    new.fait_par := left(coalesce(v_espace.membre_nom,
      (select coalesce(nullif(btrim(a.contact), ''), a.nom) from public.clients a where a.id = v_espace.client_id), ''), 120);
    return new;
  end if;

  select c.budget_ads into v_mode from public.clients c where c.id = new.client_id and c.user_id = (select auth.uid());
  if v_mode is null then
    raise exception 'Ce client est introuvable';
  end if;
  new.user_id := (select auth.uid());
  new.etat := 'ouvert';
  new.cree_par_client := false;
  new.fait_par := '';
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

-- 12. Les résultats d'un bon de commande : un project manager, ceux de ses clients.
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
      select 1 from public.espace_qui() q
      where (q.membre_id is null and b.client_id in (select public.societes_du_groupe(q.client_id)))
        or exists (select 1 from public.clients c where c.id = b.client_id and c.agence_id = q.client_id
          and (q.membre_id is null or c.pm_id = q.membre_id))
    ) then 'client'
  end
  from public.budgets b
  where b.id = p_budget and b.etat in ('ouvert', 'termine');
$$;

-- 13. Les colonnes de l'espace : un choix pour toute l'équipe de l'agence.
create or replace function public.espace_choisir_colonnes(p_prereglage text, p_colonnes text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_prereglage is null or p_prereglage !~ '^[a-z_]{0,40}$' then
    raise exception 'Préréglage inconnu';
  end if;
  if coalesce(cardinality(p_colonnes), 0) > 40
    or exists (select 1 from unnest(coalesce(p_colonnes, '{}'::text[])) c(cle) where c.cle is null or c.cle !~ '^[a-z0-9_]{1,40}$') then
    raise exception 'Colonnes inconnues';
  end if;
  update public.espaces
    set colonnes_prereglage = p_prereglage, colonnes = coalesce(p_colonnes, '{}'::text[])
    where client_id = (select q.client_id from public.espace_qui() q limit 1);
  if not found then
    raise exception 'Votre espace est introuvable';
  end if;
end;
$$;

-- 14. Le mot de passe choisi : la première connexion du propriétaire ou du project manager.
create or replace function public.espace_mot_de_passe_choisi()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.espaces
    set connecte_le = coalesce(connecte_le, now()), jeton = null, jeton_jusqua = null
    where user_id = (select auth.uid());
  update public.espace_membres
    set connecte_le = coalesce(connecte_le, now()), jeton = null, jeton_jusqua = null
    where user_id = (select auth.uid());
$$;

-- 15. L'équipe, pour le propriétaire de l'agence : lui (ses clients sont ceux sans project manager), puis chaque project
-- manager et ses clients confiés. Rien pour un project manager.
create or replace function public.espace_equipe()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'proprietaire', jsonb_build_object(
      'nom', coalesce(nullif(btrim(a.contact), ''), a.nom), 'email', e.email, 'invite_le', e.invite_le, 'connecte_le', e.connecte_le,
      'clients', (select count(*) from public.clients c where c.agence_id = a.id and c.pm_id is null)
    ),
    'membres', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'nom', m.nom, 'email', m.email, 'invite_le', m.invite_le, 'connecte_le', m.connecte_le,
        'clients', (select count(*) from public.clients c where c.pm_id = m.id)
      ) order by m.nom)
      from public.espace_membres m where m.agence_id = e.client_id
    ), '[]'::jsonb)
  )
  from public.espaces e
  join public.clients a on a.id = e.client_id and a.type = 'agence'
  where e.user_id = (select auth.uid());
$$;

-- 16. Confier un client à un project manager (vide : au propriétaire). Le propriétaire de l'agence seulement.
create or replace function public.espace_confier_client(p_client uuid, p_membre uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agence uuid;
begin
  select c.agence_id into v_agence
    from public.espaces e join public.clients c on c.agence_id = e.client_id
    where e.user_id = (select auth.uid()) and c.id = p_client;
  if v_agence is null then
    raise exception 'Ce client est introuvable';
  end if;
  if p_membre is not null and not exists (select 1 from public.espace_membres m where m.id = p_membre and m.agence_id = v_agence) then
    raise exception 'Ce project manager n’est pas dans votre équipe';
  end if;
  update public.clients set pm_id = p_membre where id = p_client;
end;
$$;

revoke execute on function public.espace_equipe(), public.espace_confier_client(uuid, uuid) from public, anon;
grant execute on function public.espace_equipe(), public.espace_confier_client(uuid, uuid) to authenticated;

commit;
