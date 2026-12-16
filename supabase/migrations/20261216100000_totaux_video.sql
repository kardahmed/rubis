-- Media buying, colonnes Vidéo et Interactions « depuis le début » : elles doivent venir de la même lecture que les autres
-- chiffres de la ligne (les totaux lus chez Meta), sinon un taux mélange des chiffres de deux heures différentes
-- (vu le 16/12/2026 : des vues de 3 secondes lues à l'instant, divisées par des impressions lues 19 heures plus tôt).
alter table public.meta_totaux
  add column if not exists p25 bigint not null default 0,
  add column if not exists p50 bigint not null default 0,
  add column if not exists p75 bigint not null default 0,
  add column if not exists p95 bigint not null default 0,
  add column if not exists p100 bigint not null default 0;

-- Sur une période : la somme des jours. Depuis le début (p_depuis vide) : les totaux de Meta.
create or replace function public.meta_sommes(p_niveau text, p_depuis date, p_jusqua date, p_campagnes text[])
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
  appels numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select * from (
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
      greatest(coalesce(sum((j.actions ->> 'click_to_call_native_call_placed')::numeric), 0), coalesce(sum((j.actions ->> 'click_to_call_call_confirm')::numeric), 0))
    from public.meta_jours j
    where p_depuis is not null
      and j.user_id = (select auth.uid())
      and j.campagne_id = any (p_campagnes)
      and j.jour >= p_depuis
      and j.jour <= p_jusqua
    group by 1
    union all
    select
      t.id,
      t.lectures,
      t.vues_3s,
      t.thruplays,
      t.p25,
      t.p50,
      t.p75,
      t.p95,
      t.p100,
      coalesce((t.actions ->> 'post_reaction')::numeric, 0),
      coalesce((t.actions ->> 'comment')::numeric, 0),
      coalesce((t.actions ->> 'post')::numeric, 0),
      coalesce((t.actions ->> 'onsite_conversion.post_save')::numeric, 0),
      coalesce((t.actions ->> 'onsite_conversion.messaging_conversation_started_7d')::numeric, 0),
      greatest(coalesce((t.actions ->> 'click_to_call_native_call_placed')::numeric, 0), coalesce((t.actions ->> 'click_to_call_call_confirm')::numeric, 0))
    from public.meta_totaux t
    where p_depuis is null
      and t.user_id = (select auth.uid())
      and t.niveau = p_niveau
      and case p_niveau
        when 'campagne' then t.id = any (p_campagnes)
        when 'adset' then t.id in (select s.id from public.meta_adsets s where s.user_id = (select auth.uid()) and s.campagne_id = any (p_campagnes))
        else t.id in (select a.id from public.meta_ads a where a.user_id = (select auth.uid()) and a.campagne_id = any (p_campagnes))
      end
  ) x
  order by 1
$$;
revoke all on function public.meta_sommes(text, date, date, text[]) from public, anon;
grant execute on function public.meta_sommes(text, date, date, text[]) to authenticated, service_role;

-- Les totaux sont à relire une fois pour remplir les nouvelles colonnes.
update public.meta_comptes set totaux_lus_le = null where lu;
