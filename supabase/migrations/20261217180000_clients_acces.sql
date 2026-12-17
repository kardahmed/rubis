-- Accès à la plateforme (maquette validée le 17/12/2026) : un client sans accès n'a pas d'espace et ne peut pas être invité ;
-- il reçoit ses rapports. Les clients déjà créés gardent leur accès.
alter table public.clients add column if not exists acces boolean not null default true;
