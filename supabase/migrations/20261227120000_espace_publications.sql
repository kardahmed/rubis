-- La page Publications dans l'espace du client (maquette du 27/12/2026) : visible une fois publiée, comme les autres pages.
-- Le client voit les publications datées de la page (organiques et pubs en dark post) : le contenu, où, le format, quand, le
-- statut, et le lien du post une fois publiée. Restent chez moi : la légende, les hashtags, le lien du média, les contenus
-- à relier et à planifier ; les pubs des campagnes restent sur sa page Ads.
-- Le titre du contenu vient d'ici : le client n'a pas forcément la page où il est (Stratégie créatives ou Design).
begin;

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
      (select s.nom from public.clients s where s.id = m.client_id) as societe,
      m.brief_publie_le,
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
          'suivi', pg.suivi,
          'publications', case when pg.genre = 'publications' then coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', x->>'id',
              'titre', coalesce(
                (select v->>'titre'
                   from public.mission_pages c
                   cross join lateral jsonb_array_elements(case when jsonb_typeof(c.videos) = 'array' then c.videos else '[]'::jsonb end) v
                  where x->'contenu'->>'genre' = 'video' and c.mission_id = m.id
                    and c.id::text = x->'contenu'->>'page' and v->>'id' = x->'contenu'->>'id'
                  limit 1),
                (select 'Visuel ' || w.n
                   from public.mission_pages c
                   cross join lateral jsonb_array_elements(case when jsonb_typeof(c.visuels) = 'array' then c.visuels else '[]'::jsonb end) with ordinality w(v, n)
                  where x->'contenu'->>'genre' = 'visuel' and c.mission_id = m.id
                    and c.id::text = x->'contenu'->>'page' and w.v->>'id' = x->'contenu'->>'id'
                  limit 1),
                'Publication'),
              'trace', coalesce(
                (select case when coalesce(w.v->>'texte', '') = '' then ''
                             when length(w.v->>'texte') > 64 then '« ' || rtrim(left(w.v->>'texte', 60)) || ' … »'
                             else '« ' || (w.v->>'texte') || ' »' end
                   from public.mission_pages c
                   cross join lateral jsonb_array_elements(case when jsonb_typeof(c.visuels) = 'array' then c.visuels else '[]'::jsonb end) w(v)
                  where x->'contenu'->>'genre' = 'visuel' and c.mission_id = m.id
                    and c.id::text = x->'contenu'->>'page' and w.v->>'id' = x->'contenu'->>'id'
                  limit 1),
                ''),
              'diffusion', x->>'diffusion', 'plateformes', x->'plateformes', 'format', x->>'format',
              'date', x->>'date', 'heure', x->>'heure', 'statut', x->>'statut',
              'lien_post', case when x->>'statut' = 'publiee' then x->>'lien_post' else '' end,
              'publiee_le', x->>'publiee_le'
            ) order by x->>'date', x->>'heure')
            from jsonb_array_elements(pg.publications) x
            where coalesce(x->>'date', '') <> ''
          ), '[]'::jsonb) else '[]'::jsonb end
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
    where m.client_id in (select public.societes_du_groupe(p_client))
  ) p;
$$;
revoke all on function public.espace_projets_de(uuid) from public, anon, authenticated;

commit;
