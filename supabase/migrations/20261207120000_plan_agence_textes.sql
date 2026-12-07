-- L'acceptation d'un plan d'agence garde aussi le texte et le titre de chaque ad (et ce que j'ai corrigé à la vérification).
create or replace function public.accepter_plan_agence(p_plan uuid, p_campagnes jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan record;
  v_c jsonb;
  v_a jsonb;
  v_x jsonb;
  v_campagne uuid;
  v_adset uuid;
begin
  if (select public.est_client()) then
    raise exception 'Réservé à l’agence';
  end if;
  select p.id, p.etat, p.budget_id into v_plan from public.plans_agence p where p.id = p_plan for update;
  if not found then
    raise exception 'Ce plan est introuvable';
  end if;
  if v_plan.etat <> 'envoye' then
    raise exception 'Ce plan n’attend pas de réponse';
  end if;
  if exists (select 1 from public.campagnes k where k.budget_id = v_plan.budget_id) then
    raise exception 'Ce bon de commande a déjà des campagnes';
  end if;
  if jsonb_typeof(p_campagnes) <> 'array' or jsonb_array_length(p_campagnes) = 0 then
    raise exception 'Ce plan n’a pas de campagne';
  end if;

  for v_c in select value from jsonb_array_elements(p_campagnes) loop
    insert into public.campagnes (budget_id, ordre, nom, plateforme, objectif, lieu, zone, compte_id, mode, budget_usd, cout, cpm, objectif_calcule, debut, fin)
    values (
      v_plan.budget_id, (v_c->>'ordre')::integer, v_c->>'nom', v_c->>'plateforme', v_c->>'objectif', coalesce(v_c->>'lieu', ''),
      coalesce(v_c->>'zone', ''), (v_c->>'compte_id')::uuid, v_c->>'mode', (v_c->>'budget_usd')::numeric, (v_c->>'cout')::numeric,
      coalesce((v_c->>'cpm')::boolean, false), (v_c->>'objectif_calcule')::integer, nullif(v_c->>'debut', '')::date, nullif(v_c->>'fin', '')::date
    )
    returning id into v_campagne;
    for v_a in select value from jsonb_array_elements(coalesce(v_c->'adsets', '[]'::jsonb)) loop
      insert into public.adsets (campagne_id, ordre, ciblage, budget_usd, objectif_calcule, audience, placements)
      values (
        v_campagne, (v_a->>'ordre')::integer, coalesce(v_a->>'ciblage', ''), nullif(v_a->>'budget_usd', '')::numeric,
        nullif(v_a->>'objectif_calcule', '')::integer,
        case when jsonb_typeof(v_a->'audience') = 'object' then v_a->'audience' end,
        case when jsonb_typeof(v_a->'placements') = 'object' then v_a->'placements' end
      )
      returning id into v_adset;
      for v_x in select value from jsonb_array_elements(coalesce(v_a->'ads', '[]'::jsonb)) loop
        insert into public.ads (adset_id, ordre, lien_type, lien_url, drive_url, texte, titre, creatif)
        values (
          v_adset, (v_x->>'ordre')::integer, v_x->>'lien_type', coalesce(v_x->>'lien_url', ''), coalesce(v_x->>'drive_url', ''),
          left(coalesce(v_x->>'texte', ''), 2000), left(coalesce(v_x->>'titre', ''), 255), v_x->>'creatif'
        );
      end loop;
    end loop;
  end loop;

  update public.plans_agence set etat = 'accepte', repondu_le = now(), updated_at = now() where id = p_plan;
end;
$$;
revoke execute on function public.accepter_plan_agence(uuid, jsonb) from public, anon;
grant execute on function public.accepter_plan_agence(uuid, jsonb) to authenticated;
