-- Vidéo vue à 25, 50, 75, 95, 100 % : une colonne par seuil, comme chez Meta et TikTok (Ahmad, 21/12/2026).
-- Les indicateurs cachés d'un client passent de « video_pct » aux cinq clés p25, p50, p75, p95, p100. Chaque fonction qui ne
-- rend une mesure que si son indicateur est autorisé lit désormais la clé de son seuil ; l'ancienne clé reste lue, au cas où.
-- Les mêmes fonctions rendent aussi les lectures de la vidéo (« lectures »), nouvelle colonne de l'espace client.
begin;

update public.clients
set indicateurs_caches = (
  select coalesce(array_agg(distinct u.c order by u.c), '{}'::text[])
  from unnest(array_remove(indicateurs_caches, 'video_pct') || array['p25', 'p50', 'p75', 'p95', 'p100']) as u(c)
)
where 'video_pct' = any(indicateurs_caches);

do $$
declare
  f record;
  def text;
  k text;
begin
  for f in
    select p.oid
    from pg_proc p
    join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%video_pct%'
  loop
    def := pg_get_functiondef(f.oid);
    foreach k in array array['p25', 'p50', 'p75', 'p95', 'p100'] loop
      def := replace(
        def,
        format('not (array[''video_pct'']::text[] <@ m.indicateurs_caches) as %s', k),
        format('not (array[''%s'', ''video_pct'']::text[] && m.indicateurs_caches) as %s', k, k)
      );
    end loop;
    if position('array[''video_pct'']::text[] <@' in def) > 0 then
      raise exception 'Fonction % : une mesure vidéo lit encore « video_pct » seul', f.oid::regprocedure;
    end if;
    -- Les lectures de la vidéo (nouvelle colonne, même jour) : la mesure suit son indicateur, juste après les vues à 100 %.
    def := replace(
      def,
      '&& m.indicateurs_caches) as p100,',
      E'&& m.indicateurs_caches) as p100,\n      not (array[''lectures'']::text[] <@ m.indicateurs_caches) as lectures,'
    );
    def := replace(
      def,
      '''p100'', case when p.p100 then coalesce(t.p100, 0) end,',
      E'''p100'', case when p.p100 then coalesce(t.p100, 0) end,\n            ''lectures'', case when p.lectures then coalesce(t.lectures, 0) end,'
    );
    if position('as lectures,' in def) = 0 or position('''lectures'', case when p.lectures' in def) = 0 then
      raise exception 'Fonction % : les lectures de la vidéo n''ont pas pu être ajoutées', f.oid::regprocedure;
    end if;
    execute def;
  end loop;
end;
$$;

commit;
