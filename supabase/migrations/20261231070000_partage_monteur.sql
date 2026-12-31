-- Le lien du monteur (proposition validée le 31/12/2026) : la page Stratégie créatives se partage, pour qu'il dépose la
-- vidéo finale de chaque vidéo. La fonction des liens sans compte ne rend le brief, l'échéance, la charte et les visuels
-- que pour une page Design (le lien du designer, inchangé). Pour les autres pages (Publications, Stratégie créatives) :
-- seulement de quoi nommer la page ; ce que leur lien montre se lit côté serveur, d'après le lien. Le lien du monteur ne
-- donne donc ni le brief ni la stratégie de la page, seulement ses vidéos.
begin;

create or replace function public.projet_partage(p_jeton text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'projet', m.nom, 'client', c.nom, 'titre', p.titre, 'genre', p.genre,
    'brief', case when p.genre = 'design' then p.brief end,
    'echeance', case when p.genre = 'design' then p.echeance end,
    'blocs', case when p.genre = 'design' then p.blocs end,
    'visuels', case when p.genre = 'design' then p.visuels end
  )
  from public.mission_pages p
  join public.missions m on m.id = p.mission_id
  join public.clients c on c.id = m.client_id
  where p_jeton ~ '^[A-Za-z0-9_-]{20,64}$' and p.partage = p_jeton;
$$;
revoke all on function public.projet_partage(text) from public;
grant execute on function public.projet_partage(text) to anon, authenticated;

commit;
