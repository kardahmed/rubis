-- Créatifs, filtre par page (demande d'Ahmad du 16/12/2026) : la page Facebook de chaque pub, celle au nom de qui elle est publiée.
-- Rubis la lit chez Meta avec l'apparence des pubs, une fois par heure. « page_nom » : le nom d'une page que mes comptes
-- ne listent pas (la page d'un client) ; pour les autres, le nom est dans meta_pages.
alter table public.meta_ads
  add column if not exists page_id text not null default '' check (page_id ~ '^[0-9]{0,32}$'),
  add column if not exists page_nom text not null default '' check (char_length(page_nom) <= 200);
create index if not exists meta_ads_page on public.meta_ads (user_id, page_id) where page_id <> '';
