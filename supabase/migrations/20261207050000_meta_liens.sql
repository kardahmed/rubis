-- La valeur en dollars d'une unité de la devise d'un compte de Meta, telle que je la compte (« 1 roupie = 0,012 $ »).
-- Vide tant que je ne l'ai pas donnée : les montants restent alors dans la devise du compte.
alter table public.meta_comptes add column if not exists valeur_dollar numeric(18, 8);
alter table public.meta_comptes drop constraint if exists meta_comptes_valeur_dollar_positive;
alter table public.meta_comptes add constraint meta_comptes_valeur_dollar_positive check (valeur_dollar is null or valeur_dollar > 0);
grant update (valeur_dollar) on public.meta_comptes to authenticated;

-- Une campagne du plan se relie à sa campagne sur Meta : ses chiffres viennent alors de Meta.
-- Une campagne de Meta ne se relie qu'à une seule campagne du plan.
alter table public.campagnes add column if not exists meta_campagne_id text;
alter table public.campagnes drop constraint if exists campagnes_meta_campagne_forme;
alter table public.campagnes add constraint campagnes_meta_campagne_forme check (meta_campagne_id is null or meta_campagne_id ~ '^[0-9]{1,32}$');
create unique index if not exists campagnes_meta_campagne on public.campagnes (meta_campagne_id) where meta_campagne_id is not null;
