-- Attribution en lot (ligne 10, maquette validée le 15/12/2026) : Rubis lit le client et le numéro de bon de commande dans le nom
-- de la campagne, ou dans son tag Meta. Les tags d'une campagne (ses « étiquettes » chez Meta) se gardent ici.
alter table public.meta_campagnes add column if not exists etiquettes jsonb not null default '[]' check (jsonb_typeof(etiquettes) = 'array');
