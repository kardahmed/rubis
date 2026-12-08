-- Types de campagnes Meta (07/12/2026) : ce que l'objectif demande en plus (pixel et évènement, formulaire instantané,
-- application, catalogue), la stratégie d'enchère, et pour chaque ad son bouton d'action et son format (carrousel).
alter table public.campagnes add column if not exists meta_objet jsonb not null default '{}';
alter table public.campagnes add column if not exists enchere jsonb not null default '{}';
alter table public.ads add column if not exists cta text not null default '';
alter table public.ads add column if not exists format text not null default 'unique' check (format in ('unique', 'carrousel'));
