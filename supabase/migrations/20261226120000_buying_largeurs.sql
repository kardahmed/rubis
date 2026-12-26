-- Media buying : la largeur de chaque colonne, réglable comme dans Meta (maquette validée le 26/12/2026). On glisse le bord
-- droit d'un titre ; la largeur reste en place à la prochaine visite, sur les trois onglets. Meta et TikTok gardent chacun
-- les leurs : { "<colonne>": <largeur en pixels> }. Vide : chaque colonne a la largeur de départ de Rubis.
alter table public.buying_reglages add column if not exists largeurs jsonb not null default '{}' check (jsonb_typeof(largeurs) = 'object');
alter table public.tiktok_buying_reglages add column if not exists largeurs jsonb not null default '{}' check (jsonb_typeof(largeurs) = 'object');
