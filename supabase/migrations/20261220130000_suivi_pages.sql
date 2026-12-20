-- Le suivi d'une page entière (maquette validée le 20/12/2026), comme celui d'une vidéo : la reporter (nouvelle échéance,
-- la première est gardée), l'annuler (elle reste visible, barrée ; le client la voit annulée, sans la raison), ou la
-- réattribuer à un autre projet du client : elle y passe avec ses tâches et son journal, et une trace reste à sa place dans
-- son projet d'origine, marquée « Réattribuée ». Les raisons sont dans le journal (mission_journal), jamais côté client.
begin;

alter table public.mission_pages
  add column if not exists echeance_depart date,
  add column if not exists suivi text check (suivi in ('reattribuee', 'annulee')),
  add column if not exists suivi_le date,
  -- La trace laissée dans le projet d'origine : { mission_id, page_id, nom, le } du projet qui a reçu la page.
  add column if not exists vers jsonb check (vers is null or jsonb_typeof(vers) = 'object'),
  -- La page reçue : { mission_id, page_id, nom, le } du projet d'où elle vient (page_id : la trace).
  add column if not exists vient_de jsonb check (vient_de is null or jsonb_typeof(vient_de) = 'object');

-- Réattribuer une page, d'un seul tenant : la trace à sa place, la page dans l'autre projet (à la fin de ses pages), ses
-- tâches et son journal avec elle, et la raison notée des deux côtés. Rend la trace. Avec ma session : la base vérifie tout.
create or replace function public.reattribuer_page(p_page uuid, p_vers uuid, p_raison text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_page public.mission_pages%rowtype;
  v_origine public.missions%rowtype;
  v_cible public.missions%rowtype;
  v_trace uuid;
  v_jour date := (now() at time zone 'Africa/Algiers')::date;
  v_raison text := left(btrim(coalesce(p_raison, '')), 2000);
begin
  if v_raison = '' then
    raise exception 'raison manquante';
  end if;
  select * into v_page from public.mission_pages where id = p_page;
  if not found or v_page.suivi is not null then
    raise exception 'page introuvable';
  end if;
  select * into v_origine from public.missions where id = v_page.mission_id;
  select * into v_cible from public.missions where id = p_vers;
  if not found or v_cible.id = v_origine.id or v_cible.client_id <> v_origine.client_id then
    raise exception 'projet introuvable';
  end if;
  insert into public.mission_pages (mission_id, genre, titre, ordre, suivi, suivi_le, vers)
    values (v_origine.id, v_page.genre, v_page.titre, v_page.ordre, 'reattribuee', v_jour,
      jsonb_build_object('mission_id', v_cible.id, 'page_id', v_page.id, 'nom', v_cible.nom, 'le', v_jour))
    returning id into v_trace;
  update public.mission_pages
    set mission_id = v_cible.id,
      ordre = coalesce((select max(p.ordre) from public.mission_pages p where p.mission_id = v_cible.id), 0) + 1,
      vient_de = jsonb_build_object('mission_id', v_origine.id, 'page_id', v_trace, 'nom', v_origine.nom, 'le', v_jour)
    where id = v_page.id;
  update public.mission_taches set mission_id = v_cible.id where page_id = v_page.id;
  update public.mission_journal set mission_id = v_cible.id where page_id = v_page.id;
  insert into public.mission_journal (mission_id, page_id, element, quoi, apres, texte)
    values (v_origine.id, v_trace, null, 'reattribution', left(v_cible.nom, 200), v_raison);
  insert into public.mission_journal (mission_id, page_id, element, quoi, avant, texte)
    values (v_cible.id, v_page.id, null, 'arrivee', left(v_origine.nom, 200), v_raison);
  return v_trace;
end;
$$;
revoke all on function public.reattribuer_page(uuid, uuid, text) from public, anon;
grant execute on function public.reattribuer_page(uuid, uuid, text) to authenticated;

-- Côté client : l'état d'une page publiée (annulée), sans la raison. Même fonction qu'avant, avec « suivi » en plus.
create or replace function public.espace_projets_de(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('projets', coalesce(jsonb_agg(p order by p.debut desc, p.nom), '[]'::jsonb))
  from (
    select
      m.id, m.nom, m.statut, m.debut, m.fin, m.termine_le, m.budget_id,
      (select d.numero from public.devis d where d.id = m.devis_id) as devis,
      (select d.date from public.devis d where d.id = m.devis_id) as devis_date,
      (select d.repondu_le from public.devis d where d.id = m.devis_id and d.statut = 'accepte') as devis_accepte_le,
      (select f.numero from public.factures f where f.id = m.facture_id) as facture,
      (select count(*) from public.mission_taches t where t.mission_id = m.id and t.etat = 'fait') as fait,
      (select count(*) from public.mission_taches t where t.mission_id = m.id) as total,
      case when m.brief_publie_le is not null then m.brief end as brief,
      case when m.brief_publie_le is not null then m.objectifs else '[]'::jsonb end as objectifs,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', pg.id, 'genre', pg.genre, 'titre', pg.titre, 'ordre', pg.ordre, 'publiee_le', pg.publiee_le,
          'brief', pg.brief, 'echeance', pg.echeance, 'blocs', pg.blocs, 'videos', pg.videos, 'visuels', pg.visuels,
          'suivi', pg.suivi
        ) order by pg.ordre, pg.created_at)
        from public.mission_pages pg
        where pg.mission_id = m.id and pg.publiee_le is not null
      ), '[]'::jsonb) as pages,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id, 'titre', t.titre, 'date', t.date, 'etat', t.etat, 'cle', t.cle, 'responsable', t.responsable,
          'fait_le', t.fait_le, 'reponse', case when t.responsable = 'client' then t.reponse else '' end,
          'reponse_fichiers', case when t.responsable = 'client' then t.reponse_fichiers else '[]'::jsonb end
        ) order by t.date, t.created_at)
        from public.mission_taches t
        where t.mission_id = m.id and (t.responsable = 'client' or t.cle)
      ), '[]'::jsonb) as taches
    from public.missions m
    where m.client_id = p_client
  ) p;
$$;
revoke all on function public.espace_projets_de(uuid) from public, anon, authenticated;

commit;
