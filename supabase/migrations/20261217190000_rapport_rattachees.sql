-- Le rapport d'un client (onglet « Rapport » de sa fiche, maquette validée le 17/12/2026) : ses campagnes de Meta rattachées
-- sans bon de commande, avec leurs mesures, comme celles de son plan dans espace_ads_de (mêmes indicateurs autorisés).
-- Pour moi seul, et pour un client à moi. Ni dollars, ni coût, ni compte pub.
create or replace function public.rapport_rattachees(p_client uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with moi as (
    select c.id, c.indicateurs_caches
    from public.clients c
    where c.id = p_client and c.user_id = (select auth.uid())
  ),
  permis as (
    select
      not (array['impressions', 'cpm', 'repetition', 'ctr', 'ctr_lien', 'accroche']::text[] <@ m.indicateurs_caches) as impressions,
      not (array['couverture', 'repetition']::text[] <@ m.indicateurs_caches) as couverture,
      not (array['ctr', 'clics']::text[] <@ m.indicateurs_caches) as clics,
      not (array['clics_lien', 'ctr_lien', 'cpc_lien']::text[] <@ m.indicateurs_caches) as clics_lien,
      not (array['vues_3s', 'accroche', 'tenue']::text[] <@ m.indicateurs_caches) as vues_3s,
      not (array['thruplays', 'cout_thruplay', 'tenue']::text[] <@ m.indicateurs_caches) as thruplays,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p25,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p50,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p75,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p95,
      not (array['video_pct']::text[] <@ m.indicateurs_caches) as p100,
      not (array['reactions']::text[] <@ m.indicateurs_caches) as reactions,
      not (array['commentaires']::text[] <@ m.indicateurs_caches) as commentaires,
      not (array['partages']::text[] <@ m.indicateurs_caches) as partages,
      not (array['enregistrements']::text[] <@ m.indicateurs_caches) as enregistrements,
      not (array['conversations']::text[] <@ m.indicateurs_caches) as conversations,
      not (array['appels']::text[] <@ m.indicateurs_caches) as appels,
      not (array['appels_20s']::text[] <@ m.indicateurs_caches) as appels_20s,
      not (array['appels_60s', 'cout_appel_60s']::text[] <@ m.indicateurs_caches) as appels_60s
    from moi m
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'nom', m.nom, 'objectif_meta', m.objectif, 'resultat_type', t.resultat_type, 'etat_meta', m.etat,
    'debut', m.debut, 'fin', m.fin, 'resultat', coalesce(t.resultats, 0),
    'mesures', case when t.id is null then null else jsonb_strip_nulls(jsonb_build_object(
            'impressions', case when p.impressions then coalesce(t.impressions, 0) end,
            'couverture', case when p.couverture then coalesce(t.couverture, 0) end,
            'clics', case when p.clics then coalesce(t.clics, 0) end,
            'clics_lien', case when p.clics_lien then coalesce(t.clics_lien, 0) end,
            'vues_3s', case when p.vues_3s then coalesce(t.vues_3s, 0) end,
            'thruplays', case when p.thruplays then coalesce(t.thruplays, 0) end,
            'p25', case when p.p25 then coalesce(t.p25, 0) end,
            'p50', case when p.p50 then coalesce(t.p50, 0) end,
            'p75', case when p.p75 then coalesce(t.p75, 0) end,
            'p95', case when p.p95 then coalesce(t.p95, 0) end,
            'p100', case when p.p100 then coalesce(t.p100, 0) end,
            'reactions', case when p.reactions then coalesce((t.actions ->> 'post_reaction')::numeric, 0) end,
            'commentaires', case when p.commentaires then coalesce((t.actions ->> 'comment')::numeric, 0) end,
            'partages', case when p.partages then coalesce((t.actions ->> 'post')::numeric, 0) end,
            'enregistrements', case when p.enregistrements then coalesce((t.actions ->> 'onsite_conversion.post_save')::numeric, 0) end,
            'conversations', case when p.conversations then coalesce((t.actions ->> 'onsite_conversion.messaging_conversation_started_7d')::numeric, 0) end,
            'appels', case when p.appels then greatest(coalesce((t.actions ->> 'click_to_call_native_call_placed')::numeric, 0), coalesce((t.actions ->> 'click_to_call_call_confirm')::numeric, 0)) end,
            'appels_20s', case when p.appels_20s then coalesce((t.actions ->> 'click_to_call_native_20s_call_connect')::numeric, 0) end,
            'appels_60s', case when p.appels_60s then coalesce((t.actions ->> 'click_to_call_native_60s_call_connect')::numeric, 0) end
          )) end
  ) order by m.debut desc nulls last, m.id), '[]'::jsonb)
  from moi
  join public.meta_clients r on r.client_id = moi.id
  join public.meta_campagnes m on m.id = r.meta_campagne_id and m.user_id = r.user_id
  left join public.meta_totaux t on t.user_id = m.user_id and t.niveau = 'campagne' and t.id = m.id
  cross join permis p;
$$;
revoke all on function public.rapport_rattachees(uuid) from public, anon;
grant execute on function public.rapport_rattachees(uuid) to authenticated;
