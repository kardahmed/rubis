-- Compléments : objet d'un devis, fichiers joints (justificatifs de paiement, logo).

-- L'objet d'un devis est la désignation de sa première ligne.
create or replace view public.devis_vue with (security_invoker = true) as
select
  d.*,
  c.nom as client_nom,
  coalesce((select sum(l.net) from public.devis_lignes l where l.devis_id = d.id), 0)::integer as total,
  coalesce((select sum(a.prix_an) from public.devis_annuels a where a.devis_id = d.id), 0)::integer as total_annuel,
  (select f.id from public.factures f where f.devis_id = d.id order by f.created_at limit 1) as facture_id,
  (select f.numero from public.factures f where f.devis_id = d.id order by f.created_at limit 1) as facture_numero,
  (select l.designation from public.devis_lignes l where l.devis_id = d.id order by l.position limit 1) as objet
from public.devis d
join public.clients c on c.id = d.client_id;

-- Chemin du logo dans le casier de fichiers (vide tant qu'aucun logo n'est ajouté).
alter table public.profil add column logo text not null default '';

-- Casier privé pour les images jointes : chèques, reçus signés, avis de virement, logo.
-- Chaque fichier est rangé dans un dossier au nom de son propriétaire, qui est le seul à y accéder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('justificatifs', 'justificatifs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "justificatifs_lecture" on storage.objects for select to authenticated
  using (bucket_id = 'justificatifs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "justificatifs_ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'justificatifs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "justificatifs_remplacement" on storage.objects for update to authenticated
  using (bucket_id = 'justificatifs' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'justificatifs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "justificatifs_suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'justificatifs' and (storage.foldername(name))[1] = (select auth.uid())::text);
