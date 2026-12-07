-- Une campagne du plan envoyée à Meta par Rubis : elle y est créée en brouillon, et ses ad sets avec elle.
-- Rubis garde l'identifiant de chaque ad set créé ; une campagne envoyée ne se renvoie pas.
alter table public.campagnes add column if not exists meta_envoyee_le timestamptz;
alter table public.adsets add column if not exists meta_adset_id text;
alter table public.adsets drop constraint if exists adsets_meta_adset_forme;
alter table public.adsets add constraint adsets_meta_adset_forme check (meta_adset_id is null or meta_adset_id ~ '^[0-9]{1,32}$');
create unique index if not exists adsets_meta_adset on public.adsets (meta_adset_id) where meta_adset_id is not null;
