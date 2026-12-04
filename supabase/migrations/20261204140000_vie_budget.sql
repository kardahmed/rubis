-- Outil central de l'agence, lot 4 bis : la vie d'un budget après sa création.
-- Un bon de commande s'augmente (il ne baisse jamais), un budget se termine quand toutes ses campagnes sont arrêtées,
-- et un bon de commande terminé se relie à la facture qui le règle.
-- La table des budgets ne se modifie pas directement : chaque changement passe par une fonction, qui vérifie d'abord
-- que le budget appartient à la personne connectée.

alter table public.budgets
  add column termine_le date,
  -- Bon de commande terminé : la facture qui le règle. Une facture ne règle qu'un seul bon de commande.
  add column facture_fin_id uuid unique references public.factures (id) on delete set null;

-- Chaque augmentation reste écrite : la date, l'ancien budget et le nouveau.
create table public.budgets_augmentations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  budget_id uuid not null references public.budgets (id) on delete cascade,
  date date not null default current_date,
  ancien integer not null check (ancien > 0),
  nouveau integer not null,
  created_at timestamptz not null default now(),
  constraint budgets_augmentations_hausse check (nouveau > ancien)
);
create index budgets_augmentations_budget on public.budgets_augmentations (budget_id, created_at);

alter table public.budgets_augmentations enable row level security;
create policy "lecture" on public.budgets_augmentations for select to authenticated using (user_id = (select auth.uid()));
revoke all on table public.budgets_augmentations from anon, authenticated;
grant select on table public.budgets_augmentations to authenticated;

-- Augmente le budget d'un bon de commande ouvert. Un budget payé d'avance ne s'augmente pas : il tient à sa facture.
create function public.augmenter_budget(p_budget uuid, p_nouveau integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget record;
begin
  select b.id, b.genre, b.etat, b.budget into v_budget
    from public.budgets b where b.id = p_budget and b.user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Ce budget est introuvable';
  end if;
  if v_budget.genre <> 'bc' then
    raise exception 'Seul un bon de commande s’augmente';
  end if;
  if v_budget.etat <> 'ouvert' then
    raise exception 'Ce bon de commande n’est pas ouvert';
  end if;
  if p_nouveau is null or p_nouveau <= v_budget.budget then
    raise exception 'Le budget d’un bon de commande ne baisse jamais';
  end if;
  insert into public.budgets_augmentations (user_id, budget_id, ancien, nouveau)
    values ((select auth.uid()), v_budget.id, v_budget.budget, p_nouveau);
  update public.budgets set budget = p_nouveau where id = v_budget.id;
end;
$$;

-- Termine un budget ouvert : plus aucune campagne ne s'y ajoute. Toutes ses campagnes doivent être arrêtées.
create function public.terminer_budget(p_budget uuid)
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
    raise exception 'Ce budget est introuvable';
  end if;
  if v_budget.etat <> 'ouvert' then
    raise exception 'Ce budget n’est pas ouvert';
  end if;
  if exists (select 1 from public.campagnes c where c.budget_id = v_budget.id and c.etat <> 'terminee') then
    raise exception 'Arrête d’abord toutes les campagnes de ce budget';
  end if;
  update public.budgets set etat = 'termine', termine_le = current_date where id = v_budget.id;
end;
$$;

-- Rouvre un budget terminé par erreur, tant qu'aucune facture ne le règle.
create function public.rouvrir_budget(p_budget uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget record;
begin
  select b.id, b.etat, b.facture_fin_id into v_budget
    from public.budgets b where b.id = p_budget and b.user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Ce budget est introuvable';
  end if;
  if v_budget.etat <> 'termine' then
    raise exception 'Ce budget n’est pas terminé';
  end if;
  if v_budget.facture_fin_id is not null then
    raise exception 'Ce bon de commande est déjà facturé';
  end if;
  update public.budgets set etat = 'ouvert', termine_le = null where id = v_budget.id;
end;
$$;

-- Relie un bon de commande terminé à la facture qui le règle. Sans facture donnée, le lien est retiré.
create function public.relier_facture_budget(p_budget uuid, p_facture uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_budget record;
  v_facture record;
begin
  select b.id, b.genre, b.etat, b.client_id into v_budget
    from public.budgets b where b.id = p_budget and b.user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Ce budget est introuvable';
  end if;
  if v_budget.genre <> 'bc' then
    raise exception 'Un budget payé d’avance est déjà réglé par sa facture d’avance';
  end if;
  if v_budget.etat <> 'termine' then
    raise exception 'Termine d’abord ce bon de commande';
  end if;
  if p_facture is not null then
    select f.client_id, f.statut into v_facture
      from public.factures f where f.id = p_facture and f.user_id = (select auth.uid());
    if not found or v_facture.client_id <> v_budget.client_id then
      raise exception 'Cette facture n’est pas celle de ce client';
    end if;
    if v_facture.statut <> 'validee' then
      raise exception 'Cette facture n’est pas encore validée';
    end if;
    if exists (
      select 1 from public.budgets x
      where x.facture_id = p_facture or (x.facture_fin_id = p_facture and x.id <> v_budget.id)
    ) then
      raise exception 'Cette facture règle déjà un autre budget';
    end if;
  end if;
  update public.budgets set facture_fin_id = p_facture where id = v_budget.id;
end;
$$;

revoke execute on function
  public.augmenter_budget(uuid, integer), public.terminer_budget(uuid), public.rouvrir_budget(uuid), public.relier_facture_budget(uuid, uuid)
  from public, anon;
grant execute on function
  public.augmenter_budget(uuid, integer), public.terminer_budget(uuid), public.rouvrir_budget(uuid), public.relier_facture_budget(uuid, uuid)
  to authenticated;
