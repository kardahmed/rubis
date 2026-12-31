-- Le prix client (maquettes validées par Ahmad le 29/12/2026, choix confirmé le 30/12/2026) : le prix qu'il envoie au client
-- dans son plan média, par résultat (pour 1 000 impressions au CPM), en dinars. Sur les campagnes où il est saisi, le client
-- voit ce prix comme coût par résultat ; les autres gardent leur coût réel. Le coût prévu en dollars (cout) en est tiré au
-- prix du dollar du budget, avec plus de décimales pour que l'objectif tombe juste (3 DA à 662,50 DA le dollar : 200 000
-- vues, pas 201 258). Une seule fonction change : espace_ads_societe rend le prix de chaque campagne.
begin;

alter table public.campagnes add column if not exists prix_client numeric(14,4);
alter table public.campagnes add constraint campagnes_prix_client_positif check (prix_client is null or prix_client > 0);
alter table public.campagnes alter column cout type numeric(18,10);

do $$
declare
  f constant regprocedure := 'public.espace_ads_societe(uuid)'::regprocedure;
  def text;
  ancre constant text := $a$'objectif_calcule', k.objectif_calcule, 'resultat', k.resultat,$a$;
  ajout constant text := $a$'objectif_calcule', k.objectif_calcule, 'resultat', k.resultat,
        -- Son prix client en dinars, quand Ahmad l'a saisi (migration 20261230010000).
        'prix_client', k.prix_client,$a$;
begin
  def := pg_get_functiondef(f);
  if position('''prix_client''' in def) > 0 then
    raise exception 'espace_ads_societe rend déjà le prix client';
  end if;
  if (length(def) - length(replace(def, ancre, ''))) / length(ancre) <> 1 then
    raise exception 'espace_ads_societe : la ligne de l''objectif et du résultat n''est pas celle attendue';
  end if;
  def := replace(def, ancre, ajout);
  execute def;
end;
$$;

commit;
