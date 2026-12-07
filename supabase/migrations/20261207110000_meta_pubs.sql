-- Les pubs d'un ad du plan : leur texte et leur titre, écrits sur l'ad. Une pub d'appel porte le numéro à appeler.
alter table public.ads add column if not exists texte text not null default '';
alter table public.ads add column if not exists titre text not null default '';
alter table public.ads drop constraint if exists ads_texte_longueur;
alter table public.ads add constraint ads_texte_longueur check (char_length(texte) <= 2000);
alter table public.ads drop constraint if exists ads_titre_longueur;
alter table public.ads add constraint ads_titre_longueur check (char_length(titre) <= 255);

alter table public.ads drop constraint if exists ads_lien_type_check;
alter table public.ads add constraint ads_lien_type_check check (lien_type in ('site', 'whatsapp', 'appel', 'autre', 'aucun'));

-- La pub créée sur Meta pour cet ad. Une pub de Meta ne se relie qu'à un seul ad du plan.
alter table public.ads add column if not exists meta_ad_id text;
alter table public.ads drop constraint if exists ads_meta_ad_forme;
alter table public.ads add constraint ads_meta_ad_forme check (meta_ad_id is null or meta_ad_id ~ '^[0-9]{1,32}$');
create unique index if not exists ads_meta_ad on public.ads (meta_ad_id) where meta_ad_id is not null;

-- La page Facebook choisie à l'envoi : les pubs de la campagne parlent au nom de cette page.
alter table public.campagnes add column if not exists meta_page_id text;
alter table public.campagnes drop constraint if exists campagnes_meta_page_forme;
alter table public.campagnes add constraint campagnes_meta_page_forme check (meta_page_id is null or meta_page_id ~ '^[0-9]{1,32}$');
