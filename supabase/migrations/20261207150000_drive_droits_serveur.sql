-- Google Drive : le serveur (clé secrète) lit les fiches clients et les espaces, et écrit le dossier Drive d'un client.
grant select on table public.clients to service_role;
grant update (drive_dossier_id, drive_partage, drive_erreur) on table public.clients to service_role;
grant select on table public.espaces to service_role;
