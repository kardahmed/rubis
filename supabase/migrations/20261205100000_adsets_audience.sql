-- L'ad set Meta : son audience (Advantage+, contrôles, suggestions) et ses placements, comme dans le Gestionnaire de publicités.
alter table public.adsets add column if not exists audience jsonb not null default '{}'::jsonb;
alter table public.adsets add column if not exists placements jsonb not null default '{}'::jsonb;
