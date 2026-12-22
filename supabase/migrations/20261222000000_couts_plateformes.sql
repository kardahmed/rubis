-- Les coûts que Meta et TikTok donnent (Ahmad, 21/12/2026) : coût par clic (tous), coût pour 1 000 personnes touchées,
-- coût par vue de 3 secondes, coût par conversation. Rubis les calcule sur des mesures qu'il lit déjà. Une mesure ne sort
-- de la base que si un indicateur autorisé en a besoin : chacun de ces coûts rejoint la liste de sa mesure, dans les deux
-- fonctions qui les rendent (espace_ads_societe, rapport_rattachees_de).
begin;

do $$
declare
  f record;
  def text;
  r text[];
  n int := 0;
  remplacements text[] := array[
    array['array[''couverture'', ''repetition'']::text[] <@ m.indicateurs_caches) as couverture',
          'array[''couverture'', ''repetition'', ''cout_1000_personnes'']::text[] <@ m.indicateurs_caches) as couverture'],
    array['array[''ctr'', ''clics'']::text[] <@ m.indicateurs_caches) as clics',
          'array[''ctr'', ''clics'', ''cpc_tous'']::text[] <@ m.indicateurs_caches) as clics'],
    array['array[''vues_3s'', ''accroche'', ''tenue'']::text[] <@ m.indicateurs_caches) as vues_3s',
          'array[''vues_3s'', ''accroche'', ''tenue'', ''cout_vue_3s'']::text[] <@ m.indicateurs_caches) as vues_3s'],
    array['array[''conversations'']::text[] <@ m.indicateurs_caches) as conversations',
          'array[''conversations'', ''cout_conversation'']::text[] <@ m.indicateurs_caches) as conversations']
  ];
begin
  for f in
    select p.oid
    from pg_proc p
    join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%m.indicateurs_caches) as conversations%'
  loop
    def := pg_get_functiondef(f.oid);
    foreach r slice 1 in array remplacements loop
      if position(r[1] in def) = 0 then
        raise exception 'Fonction % : la liste de « % » n''est pas celle attendue', f.oid::regprocedure, split_part(r[1], ' as ', 2);
      end if;
      def := replace(def, r[1], r[2]);
    end loop;
    execute def;
    n := n + 1;
  end loop;
  if n <> 2 then
    raise exception '% fonction(s) modifiée(s), 2 attendues (espace_ads_societe, rapport_rattachees_de)', n;
  end if;
end;
$$;

commit;
