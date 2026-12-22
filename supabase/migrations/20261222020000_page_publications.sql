-- Publications (maquette validée le 22/12/2026) : une page « Publications » dans chaque projet, comme Meta Business Suite.
-- On produit dans Stratégie créatives et Design, on publie ici : le calendrier, la liste, chaque publication (son contenu,
-- organique ou pub, où, le format, quand, la légende, les hashtags, le lien ou le bouton, le statut et le lien du post),
-- et le lien sans compte du community manager (la colonne « partage » de la page, comme pour le designer).
begin;

-- Le genre « publications » parmi ceux d'une page.
alter table public.mission_pages drop constraint if exists mission_pages_genre_check;
alter table public.mission_pages add constraint mission_pages_genre_check
  check (genre in ('marketing', 'ads', 'creatives', 'design', 'publications', 'libre'));

-- Ses publications : [{ id, contenu: { genre ('video' | 'visuel'), page, id } | null, diffusion ('organique' | 'pub'),
-- plateformes, format, date, heure, legende, hashtags, lien, statut ('prete' | 'programmee' | 'publiee'), lien_post,
-- publiee_le }]. Les pubs liées des vidéos et des visuels s'y ajoutent à l'affichage, sans être copiées ici.
alter table public.mission_pages add column if not exists publications jsonb not null default '[]'::jsonb
  check (jsonb_typeof(publications) = 'array');

commit;
