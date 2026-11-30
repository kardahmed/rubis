-- Veille : une lecture minuscule dans la base, sans aucune donnée, appelée par la page /sante.
-- Elle garde la base active (l'offre gratuite de Supabase met en pause un projet inactif).
create function public.sante()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$ select 1 $$;

revoke execute on function public.sante() from public;
grant execute on function public.sante() to anon, authenticated;
