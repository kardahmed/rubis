-- Media buying, onglet Ads (maquette validée le 15/12/2026) : la vignette du créatif sur chaque pub.
-- L'apparence de chaque pub se lit chez Meta une fois par heure et se garde ici : l'onglet Ads l'affiche sans rien demander à Meta.
-- « largeur » et « hauteur » : celles de la vidéo ou de l'image d'origine (0 quand Meta ne les donne pas, vide tant que ce n'est pas lu).
alter table public.meta_ads
  add column if not exists genre text not null default '' check (genre in ('', 'video', 'image')),
  add column if not exists vignette text not null default '',
  add column if not exists video_id text not null default '',
  add column if not exists image_hash text not null default '',
  add column if not exists texte text not null default '',
  add column if not exists largeur integer,
  add column if not exists hauteur integer,
  add column if not exists duree numeric(10, 2),
  add column if not exists creatif_lu_le timestamptz;

alter table public.meta_comptes add column if not exists creatifs_lus_le timestamptz;
