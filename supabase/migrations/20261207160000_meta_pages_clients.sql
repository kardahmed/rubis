-- Les pages Facebook rattachées à un client (07/12/2026) : à l'envoi d'une campagne, seules les pages de son client se proposent,
-- avec leur photo et leur compte Instagram relié.
alter table public.meta_pages
  add column if not exists client_id uuid references public.clients (id) on delete set null,
  add column if not exists photo text not null default '',
  add column if not exists instagram text not null default '';
grant update (client_id) on table public.meta_pages to authenticated;
drop trigger if exists meta_pages_client_verifier on public.meta_pages;
create trigger meta_pages_client_verifier before insert or update of client_id on public.meta_pages
  for each row execute function public.meta_audiences_client_verifier();
