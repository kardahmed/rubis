-- Le jour où une campagne envoyée par Rubis est publiée sur Meta : à partir de là, son client la voit dans son espace.
alter table public.campagnes add column if not exists meta_publiee_le timestamptz;
