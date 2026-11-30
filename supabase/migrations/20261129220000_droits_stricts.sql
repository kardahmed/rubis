-- Droits au plus juste.
-- Un projet Supabase laisse par défaut aux rôles de l'API quatre droits dont Rubis n'a pas besoin
-- (TRUNCATE, REFERENCES, TRIGGER, MAINTAIN) sur toute table ou vue créée dans « public ».
-- On les retire sur l'existant et pour les tables à venir : une personne connectée garde uniquement
-- lire, ajouter, modifier, supprimer (migration « droits ») ; un visiteur non connecté n'a rien.

revoke truncate, references, trigger, maintain on all tables in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
