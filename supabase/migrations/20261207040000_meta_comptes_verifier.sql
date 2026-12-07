-- Le contrôle du compte pub relié à un compte de Meta tourne désormais avec les droits de son propriétaire.
-- Avant, il tournait avec ceux de l'appelant : le serveur, qui range la liste rendue par Meta, n'a aucun droit sur
-- comptes_pub, et la liste ne s'enregistrait pas (« permission denied for table comptes_pub »).
-- La règle ne change pas : le compte pub relié appartient à la même personne.
create or replace function public.meta_comptes_verifier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.compte_pub_id is null then
    return new;
  end if;
  if not exists (select 1 from public.comptes_pub c where c.id = new.compte_pub_id and c.user_id = new.user_id) then
    raise exception 'Compte pub introuvable';
  end if;
  return new;
end;
$$;
