-- Lot 6.4 : les notifications d'une agence partenaire, ouvertes par la cloche de son espace (décision 49 : « tout notif possible »).
-- Pas de cloche pour l'entreprise ni pour le particulier (décision 50). Elle n'y lit que ce qu'elle voit déjà :
-- jamais mes comptes pub, mes coûts ni le vrai budget. C'est moi (Rubis, de mon côté) qui les écris.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- L'agence prévenue, et le client concerné.
  agence_id uuid not null references public.clients (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  titre text not null check (titre <> ''),
  detail text not null default '',
  -- La page de son espace qui s'ouvre.
  lien text not null default '/espace' check (lien like '/espace%'),
  lue_le timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_agence on public.notifications (agence_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists "proprietaire" on public.notifications;
create policy "proprietaire" on public.notifications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.notifications;
create policy "sauf_clients" on public.notifications as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.notifications from anon, authenticated;
grant select, insert on table public.notifications to authenticated;

-- Les notifications de l'agence connectée, de la plus récente à la plus ancienne (les 200 dernières), avec le nom du client.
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
    join public.espaces e on e.client_id = n.agence_id and e.user_id = (select auth.uid())
    left join public.clients c on c.id = n.client_id
    order by n.created_at desc
    limit 200
  ) x;
$$;

-- Le nombre de notifications non lues, pour la cloche.
create or replace function public.espace_notifications_non_lues()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.notifications n
  join public.espaces e on e.client_id = n.agence_id and e.user_id = (select auth.uid())
  where n.lue_le is null;
$$;

-- L'agence marque une notification comme lue (et rend son lien), ou toutes (p_id vide).
create or replace function public.espace_notification_lue(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lien text;
begin
  if p_id is null then
    update public.notifications n set lue_le = now()
    from public.espaces e
    where e.client_id = n.agence_id and e.user_id = (select auth.uid()) and n.lue_le is null;
    return '/espace/notifications';
  end if;
  update public.notifications n set lue_le = coalesce(n.lue_le, now())
  from public.espaces e
  where n.id = p_id and e.client_id = n.agence_id and e.user_id = (select auth.uid())
  returning n.lien into v_lien;
  return coalesce(v_lien, '/espace/notifications');
end;
$$;

revoke execute on function public.espace_notifications() from public, anon;
revoke execute on function public.espace_notifications_non_lues() from public, anon;
revoke execute on function public.espace_notification_lue(uuid) from public, anon;
grant execute on function public.espace_notifications() to authenticated;
grant execute on function public.espace_notifications_non_lues() to authenticated;
grant execute on function public.espace_notification_lue(uuid) to authenticated;
