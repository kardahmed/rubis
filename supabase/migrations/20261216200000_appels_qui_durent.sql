-- Les appels qui durent (16/12/2026, proposition validée par Ahmad avec la maquette « Nigrou analyste »).
-- Meta compte un appel dès qu'il est lancé. Il donne aussi les appels de 20 secondes et de 60 secondes : ce sont eux qui disent
-- si quelqu'un a parlé. Rubis les reçoit déjà dans les actions de chaque jour ; cette fonction les additionne comme les autres.
-- Vu dans ses données : 594 appels lancés, 166 de 20 secondes, 87 de 60 secondes (campagnes « 202523412 »).

-- Le type de retour change (deux colonnes de plus) : la fonction est recréée.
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
  appels_60s numeric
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
    coalesce(sum((j.actions ->> 'click_to_call_native_60s_call_connect')::numeric), 0)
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
