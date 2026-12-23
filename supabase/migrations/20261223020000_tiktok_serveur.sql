-- TikTok : ce que le serveur fait pendant une lecture, sans personne de connecté, avec les droits du propriétaire.
-- Constaté à la première lecture (23/12/2026) : le serveur n'a aucun droit sur comptes_pub ni sur campagnes et ads.
-- 1. Le contrôle du compte pub relié à un compte de TikTok bloquait chaque mise à jour du compte (« permission denied for
--    table comptes_pub ») : la liste ne se rangeait plus et les dates de lecture ne s'écrivaient pas. Même correctif que
--    pour Meta (20261207040000) : il tourne avec les droits de son propriétaire. La règle ne change pas.
-- 2. Les campagnes de Rubis reliées à TikTok (étape 2) prennent les chiffres de TikTok à chaque lecture : une fonction
--    du serveur écrit la dépense et le résultat de la campagne sur son premier ad, et zéro sur les autres.
begin;

create or replace function public.tiktok_comptes_verifier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.compte_pub_id is null then
    return new;
  end if;
  if not exists (select 1 from public.comptes_pub c where c.id = new.compte_pub_id and c.user_id = new.user_id) then
    raise exception 'Compte pub introuvable';
  end if;
  return new;
end;
$$;

-- Le résultat suit la performance de l'objectif de la campagne (« Notoriété · Couverture ») : la même règle que la page
-- « Relier les campagnes TikTok » (src/lib/tiktok-liaison.ts, resultatTiktok).
create or replace function public.tiktok_synchroniser(p_user uuid, p_campagnes uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  k record;
  t public.tiktok_totaux%rowtype;
  v_taux numeric;
  v_resultat numeric;
  v_perf text;
  v_premier uuid;
  n integer := 0;
begin
  for k in
    select c.id, c.objectif, c.tiktok_campagne_id
    from public.campagnes c
    where c.user_id = p_user
      and c.tiktok_campagne_id is not null
      and (p_campagnes is null or c.id = any (p_campagnes))
  loop
    select * into t from public.tiktok_totaux x where x.user_id = p_user and x.niveau = 'campagne' and x.id = k.tiktok_campagne_id;
    if not found then
      continue;
    end if;
    -- Hors dollar, la dépense se convertit au taux du compte pub de Rubis relié au compte de TikTok.
    v_taux := null;
    select p.taux_dollar into v_taux
    from public.tiktok_comptes tc
    join public.comptes_pub p on p.id = tc.compte_pub_id
    where tc.user_id = p_user and tc.id = t.compte_id and tc.devise not in ('', 'USD') and p.user_id = p_user;
    v_perf := split_part(k.objectif, ' · ', 2);
    v_resultat := case
      when v_perf ~* 'couverture' then t.couverture
      when v_perf ~* 'impressions|mémorisation' then t.impressions
      when v_perf ~* 'thruplay' then t.vues_6s
      when v_perf ~ '2 s' then t.vues_2s
      when v_perf ~* 'clics|page de destination' then t.clics
      when v_perf ~* 'profil' then t.visites_profil
      when v_perf ~* 'interactions' then t.jaime + t.commentaires + t.partages
      else t.conversions
    end;
    select a.id into v_premier
    from public.ads a
    join public.adsets s on s.id = a.adset_id
    where s.campagne_id = k.id and a.user_id = p_user
    order by s.ordre, a.ordre, a.id
    limit 1;
    if v_premier is null then
      continue;
    end if;
    update public.ads
    set depense = round(t.depense, 2),
        depense_usd = round(case when v_taux > 0 then t.depense / v_taux else t.depense end, 2),
        resultat = least(greatest(round(coalesce(v_resultat, 0)), 0), 2147483647)::integer,
        resultats_au = current_date
    where id = v_premier;
    update public.ads a
    set depense = 0, depense_usd = 0, resultat = 0, resultats_au = current_date
    from public.adsets s
    where s.id = a.adset_id and s.campagne_id = k.id and a.user_id = p_user and a.id <> v_premier;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.tiktok_synchroniser(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.tiktok_synchroniser(uuid, uuid[]) to service_role;

commit;
