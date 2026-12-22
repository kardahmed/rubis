-- Les actions que Rubis lit déjà chez Meta, en colonnes comme chez Meta (Ahmad, 21/12/2026) : interactions avec la
-- publication, J'aime la Page, nouveaux contacts de messagerie, vues de page de destination, prospects, achats,
-- inscriptions terminées. Une colonne par action, dans Media buying (meta_sommes) et dans l'espace client et les rapports
-- (espace_ads_societe, rapport_rattachees_de) ; chaque mesure ne sort que si son indicateur est autorisé.
begin;

-- Media buying : les sommes d'une période, les mêmes qu'avant et les sept actions à la suite.
drop function if exists public.meta_sommes(text, date, date, text[]);
create function public.meta_sommes(p_niveau text, p_depuis date, p_jusqua date, p_campagnes text[])
returns table (
  id text,
  lectures bigint,
  vues_3s bigint,
  thruplays bigint,
  p25 bigint,
  p50 bigint,
  p75 bigint,
  p95 bigint,
  p100 bigint,
  reactions numeric,
  commentaires numeric,
  partages numeric,
  enregistrements numeric,
  conversations numeric,
  appels numeric,
  appels_20s numeric,
  appels_60s numeric,
  interactions_publication numeric,
  jaime_page numeric,
  nouveaux_contacts numeric,
  vues_destination numeric,
  prospects numeric,
  achats numeric,
  inscriptions numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    case p_niveau when 'campagne' then j.campagne_id when 'adset' then j.adset_id else j.ad_id end as id,
    sum(j.lectures)::bigint,
    sum(j.vues_3s)::bigint,
    sum(j.thruplays)::bigint,
    sum(j.p25)::bigint,
    sum(j.p50)::bigint,
    sum(j.p75)::bigint,
    sum(j.p95)::bigint,
    sum(j.p100)::bigint,
    coalesce(sum((j.actions ->> 'post_reaction')::numeric), 0),
    coalesce(sum((j.actions ->> 'comment')::numeric), 0),
    coalesce(sum((j.actions ->> 'post')::numeric), 0),
    coalesce(sum((j.actions ->> 'onsite_conversion.post_save')::numeric), 0),
    coalesce(sum((j.actions ->> 'onsite_conversion.messaging_conversation_started_7d')::numeric), 0),
    -- Un appel se compte de deux façons chez Meta selon la campagne : la plus grande des deux, jamais leur somme.
    greatest(coalesce(sum((j.actions ->> 'click_to_call_native_call_placed')::numeric), 0), coalesce(sum((j.actions ->> 'click_to_call_call_confirm')::numeric), 0)),
    -- Les appels qui ont duré au moins 20 secondes, puis au moins 60 secondes.
    coalesce(sum((j.actions ->> 'click_to_call_native_20s_call_connect')::numeric), 0),
    coalesce(sum((j.actions ->> 'click_to_call_native_60s_call_connect')::numeric), 0),
    coalesce(sum((j.actions ->> 'post_engagement')::numeric), 0),
    coalesce(sum((j.actions ->> 'like')::numeric), 0),
    coalesce(sum((j.actions ->> 'onsite_conversion.messaging_first_reply')::numeric), 0),
    coalesce(sum((j.actions ->> 'landing_page_view')::numeric), 0),
    coalesce(sum((j.actions ->> 'lead')::numeric), 0),
    coalesce(sum((j.actions ->> 'purchase')::numeric), 0),
    coalesce(sum((j.actions ->> 'complete_registration')::numeric), 0)
  from public.meta_jours j
  where j.user_id = (select auth.uid())
    and j.campagne_id = any (p_campagnes)
    and (p_depuis is null or j.jour >= p_depuis)
    and j.jour <= p_jusqua
  group by 1
  order by 1
$$;
revoke all on function public.meta_sommes(text, date, date, text[]) from public, anon;
grant execute on function public.meta_sommes(text, date, date, text[]) to authenticated, service_role;

-- Espace client et rapports : sept mesures de plus, chacune suivant son indicateur.
do $$
declare
  f record;
  def text;
  n int := 0;
  ancre_permis constant text := 'not (array[''appels_60s'', ''cout_appel_60s'']::text[] <@ m.indicateurs_caches) as appels_60s';
  ancre_json constant text := '''appels_60s'', case when p.appels_60s then coalesce((t.actions ->> ''click_to_call_native_60s_call_connect'')::numeric, 0) end';
begin
  for f in
    select p.oid
    from pg_proc p
    join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%m.indicateurs_caches) as appels_60s%'
  loop
    def := pg_get_functiondef(f.oid);
    if (length(def) - length(replace(def, ancre_permis, ''))) / length(ancre_permis) <> 1
       or (length(def) - length(replace(def, ancre_json, ''))) / length(ancre_json) <> 1 then
      raise exception 'Fonction % : la fin de la liste des mesures n''est pas celle attendue', f.oid::regprocedure;
    end if;
    def := replace(def, ancre_permis, ancre_permis || E',\n'
      || E'      not (array[''interactions_publication'']::text[] <@ m.indicateurs_caches) as interactions_publication,\n'
      || E'      not (array[''jaime_page'']::text[] <@ m.indicateurs_caches) as jaime_page,\n'
      || E'      not (array[''nouveaux_contacts'']::text[] <@ m.indicateurs_caches) as nouveaux_contacts,\n'
      || E'      not (array[''vues_destination'']::text[] <@ m.indicateurs_caches) as vues_destination,\n'
      || E'      not (array[''prospects'']::text[] <@ m.indicateurs_caches) as prospects,\n'
      || E'      not (array[''achats'']::text[] <@ m.indicateurs_caches) as achats,\n'
      || E'      not (array[''inscriptions'']::text[] <@ m.indicateurs_caches) as inscriptions');
    def := replace(def, ancre_json, ancre_json || E',\n'
      || E'            ''interactions_publication'', case when p.interactions_publication then coalesce((t.actions ->> ''post_engagement'')::numeric, 0) end,\n'
      || E'            ''jaime_page'', case when p.jaime_page then coalesce((t.actions ->> ''like'')::numeric, 0) end,\n'
      || E'            ''nouveaux_contacts'', case when p.nouveaux_contacts then coalesce((t.actions ->> ''onsite_conversion.messaging_first_reply'')::numeric, 0) end,\n'
      || E'            ''vues_destination'', case when p.vues_destination then coalesce((t.actions ->> ''landing_page_view'')::numeric, 0) end,\n'
      || E'            ''prospects'', case when p.prospects then coalesce((t.actions ->> ''lead'')::numeric, 0) end,\n'
      || E'            ''achats'', case when p.achats then coalesce((t.actions ->> ''purchase'')::numeric, 0) end,\n'
      || E'            ''inscriptions'', case when p.inscriptions then coalesce((t.actions ->> ''complete_registration'')::numeric, 0) end');
    execute def;
    n := n + 1;
  end loop;
  if n <> 2 then
    raise exception '% fonction(s) modifiée(s), 2 attendues (espace_ads_societe, rapport_rattachees_de)', n;
  end if;
end;
$$;

commit;
