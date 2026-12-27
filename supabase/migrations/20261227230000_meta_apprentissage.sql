-- Media buying : la diffusion comme chez Meta (maquette validée par Ahmad le 27/12/2026). Meta dit si un ad set est encore en
-- apprentissage (« LEARNING »), s'il en est sorti (« SUCCESS ») ou si son apprentissage est limité (« FAIL ») ; ses pubs le
-- montrent comme lui. Vide : Meta ne l'a pas dit (ad set en pause, archivé, ou pas encore relu).
alter table public.meta_adsets add column if not exists apprentissage text not null default '' check (char_length(apprentissage) <= 40);
