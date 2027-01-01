-- Accès des clients : le serveur note l'avancement par plateforme quand le client partage par son lien (sans compte).
grant select, insert, update on table public.acces_plateformes to service_role;
