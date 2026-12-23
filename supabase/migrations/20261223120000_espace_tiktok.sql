-- TikTok, étape 3 (maquette « Espace client : Ads, cases TikTok remplies », 22/12/2026) : dans l'espace client, une campagne
-- du plan reliée à TikTok rend ce que TikTok mesure comme Meta, chaque mesure suivant son indicateur : impressions,
-- couverture, clics sur un lien (les clics de TikTok, vers la destination), lectures de la vidéo, vues à 25, 50, 75 et 100 %,
-- réactions (les « J’aime » de TikTok), commentaires et partages. Ce que TikTok ne mesure pas comme Meta reste « — » :
-- ThruPlays, vues de 3 secondes, vues à 95 %, enregistrements, conversations, appels.
-- Une seule fonction change : espace_ads_societe. Les campagnes rattachées des rapports (rapport_rattachees_de) viennent
-- toutes de Meta.
begin;

do $$
declare
  f constant regprocedure := 'public.espace_ads_societe(uuid)'::regprocedure;
  def text;
  ancre constant text := $a$where t.user_id = k.user_id and t.niveau = 'campagne' and t.id = k.meta_campagne_id
        ) end,$a$;
  ajout constant text := $a$where t.user_id = k.user_id and t.niveau = 'campagne' and t.id = k.meta_campagne_id
        )
        -- Reliée à TikTok : ce que TikTok mesure comme Meta (migration 20261223120000).
        when k.tiktok_campagne_id is not null then (
          select jsonb_strip_nulls(jsonb_build_object(
            'impressions', case when p.impressions then coalesce(t.impressions, 0) end,
            'couverture', case when p.couverture then coalesce(t.couverture, 0) end,
            'clics_lien', case when p.clics_lien then coalesce(t.clics, 0) end,
            'lectures', case when p.lectures then coalesce(t.lectures, 0) end,
            'p25', case when p.p25 then coalesce(t.p25, 0) end,
            'p50', case when p.p50 then coalesce(t.p50, 0) end,
            'p75', case when p.p75 then coalesce(t.p75, 0) end,
            'p100', case when p.p100 then coalesce(t.p100, 0) end,
            'reactions', case when p.reactions then coalesce(t.jaime, 0) end,
            'commentaires', case when p.commentaires then coalesce(t.commentaires, 0) end,
            'partages', case when p.partages then coalesce(t.partages, 0) end
          ))
          from public.tiktok_totaux t cross join permis p
          where t.user_id = k.user_id and t.niveau = 'campagne' and t.id = k.tiktok_campagne_id
        ) end,$a$;
begin
  def := pg_get_functiondef(f);
  if position('tiktok_totaux' in def) > 0 then
    raise exception 'espace_ads_societe lit déjà TikTok';
  end if;
  if (length(def) - length(replace(def, ancre, ''))) / length(ancre) <> 1 then
    raise exception 'espace_ads_societe : la fin des mesures de Meta n''est pas celle attendue';
  end if;
  if position('as impressions,' in def) = 0 or position('as couverture,' in def) = 0 or position('as clics_lien,' in def) = 0
     or position('as lectures,' in def) = 0 or position('as p25,' in def) = 0 or position('as p100,' in def) = 0
     or position('as reactions,' in def) = 0 or position('as commentaires,' in def) = 0 or position('as partages,' in def) = 0 then
    raise exception 'espace_ads_societe : un indicateur attendu manque';
  end if;
  def := replace(def, ancre, ajout);
  execute def;
end;
$$;

commit;
