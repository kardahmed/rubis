-- L'onglet « Analyse » des campagnes (maquette validée le 25/12/2026) : dans l'espace client, une campagne reliée à TikTok
-- rend aussi ses vues de 2 secondes, comme ses vues de 6 secondes (migration 20261224020000) : elles suivent l'indicateur
-- « Vues de 3 secondes » (la vue courte de Meta) que je montre au client. Une seule fonction change : espace_ads_societe.
begin;

do $$
declare
  f constant regprocedure := 'public.espace_ads_societe(uuid)'::regprocedure;
  def text;
  ancre constant text := $a$'visites_profil', case when p.clics then coalesce(t.visites_profil, 0) end
          ))
          from public.tiktok_totaux t cross join permis p$a$;
  ajout constant text := $a$'visites_profil', case when p.clics then coalesce(t.visites_profil, 0) end,
            -- Ses vues de 2 secondes (migration 20261225110000), qui suivent « Vues de 3 secondes ».
            'vues_2s', case when p.vues_3s then coalesce(t.vues_2s, 0) end
          ))
          from public.tiktok_totaux t cross join permis p$a$;
begin
  def := pg_get_functiondef(f);
  if position('''vues_2s''' in def) > 0 then
    raise exception 'espace_ads_societe rend déjà les vues de 2 secondes de TikTok';
  end if;
  if (length(def) - length(replace(def, ancre, ''))) / length(ancre) <> 1 then
    raise exception 'espace_ads_societe : la fin des mesures de TikTok n''est pas celle attendue';
  end if;
  if position(' as vues_3s' in def) = 0 then
    raise exception 'espace_ads_societe : l''indicateur des vues de 3 secondes manque';
  end if;
  def := replace(def, ancre, ajout);
  execute def;
end;
$$;

commit;
