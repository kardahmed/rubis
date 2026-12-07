-- Un ad peut prendre son créatif dans Meta au lieu de Drive : une image ou une vidéo du compte pub,
-- une publication de la page Facebook, ou une publication Instagram (« Utiliser une publication existante »).
-- { genre: 'image' | 'video' | 'publication' | 'instagram', id, apercu, nom }
alter table public.ads add column if not exists meta_media jsonb;
