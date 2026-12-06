-- Frais d'une facture (maquette validée le 06/12/2026) : une dépense de la trésorerie peut viser une facture validée,
-- pour voir ce que la facture rapporte vraiment (ce que le client a payé, moins ses frais). Jamais montré au client :
-- les sorties restent sous « proprietaire » + « sauf_clients ».
alter table public.mouvements add column if not exists facture_id uuid references public.factures (id) on delete set null;

-- Seules les dépenses vont à une facture : la pub garde son bon de commande, les frais récurrents et le reste n'en ont pas.
alter table public.mouvements drop constraint if exists mouvements_facture_depenses;
alter table public.mouvements add constraint mouvements_facture_depenses check (facture_id is null or genre = 'depense');
create index if not exists mouvements_facture on public.mouvements (facture_id) where facture_id is not null;

-- Une dépense ne vise qu'une facture validée de la même personne.
create or replace function public.mouvements_facture_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.facture_id is not null and not exists (
    select 1 from public.factures f where f.id = new.facture_id and f.user_id = new.user_id and f.statut = 'validee'
  ) then
    raise exception 'facture introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists mouvements_facture on public.mouvements;
create trigger mouvements_facture before insert or update of facture_id on public.mouvements
  for each row execute function public.mouvements_facture_verifier();
