-- Une demande de campagne a trois statuts : envoyée (à traiter), campagne préparée (liée à sa campagne), classée sans campagne.
alter table public.demandes add column if not exists campagne_id uuid references public.campagnes (id) on delete set null;
alter table public.demandes drop constraint if exists demandes_etat_check;
update public.demandes set etat = case when campagne_id is null then 'classee' else 'preparee' end where etat = 'traitee';
alter table public.demandes add constraint demandes_etat_check check (etat in ('envoyee', 'preparee', 'classee'));

-- Les demandes du client connecté, avec le nom de la campagne préparée.
create or replace function public.espace_demandes()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'texte', d.texte, 'etat', d.etat, 'date', (d.created_at at time zone 'Africa/Algiers')::date,
    'traitee_le', d.traitee_le, 'campagne', k.nom
  ) order by d.created_at desc), '[]'::jsonb)
  from public.espaces e
  join public.demandes d on d.client_id = e.client_id
  left join public.campagnes k on k.id = d.campagne_id
  where e.user_id = (select auth.uid());
$$;
revoke all on function public.espace_demandes() from public, anon;
grant execute on function public.espace_demandes() to authenticated;
