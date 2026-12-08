-- Un devis accepté se rouvre quand le client demande des changements (08/12/2026), tant qu'il n'est pas facturé :
-- la demande entre dans l'historique, le devis repasse « En négociation », puis une nouvelle version s'envoie.
create or replace function public.noter_negociation_devis(p_devis uuid, p_jour date, p_demande text, p_montant integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_devis public.devis%rowtype;
  v_jour date := (now() at time zone 'Africa/Algiers')::date;
begin
  select * into v_devis from public.devis where id = p_devis for update;
  if v_devis.id is null then
    raise exception 'Devis introuvable';
  end if;
  if v_devis.statut not in ('envoye', 'negociation', 'accepte') then
    raise exception 'Seul un devis envoyé peut être négocié';
  end if;
  -- Un devis accepté se rouvre tant qu'aucune facture n'en est sortie (le client ajoute des services).
  if v_devis.statut = 'accepte' and exists (select 1 from public.factures fa where fa.devis_id = p_devis) then
    raise exception 'Ce devis est déjà facturé';
  end if;
  if coalesce(btrim(p_demande), '') = '' then
    raise exception 'Écris ce que le client demande';
  end if;
  if char_length(p_demande) > 1000 then
    raise exception 'La demande est trop longue';
  end if;
  if p_montant is not null and p_montant < 0 then
    raise exception 'Le montant proposé ne peut pas être négatif';
  end if;
  if p_jour is null or p_jour > v_jour then
    raise exception 'Choisis la date d’aujourd’hui ou d’un jour passé';
  end if;

  -- Un autre jour : l'entrée se range après les précédentes et garde le jour choisi pour l'affichage.
  insert into public.devis_historique (user_id, devis_id, quand, type, version, details)
  values (
    v_devis.user_id, p_devis,
    case when p_jour = v_jour then now() else greatest(
      coalesce((select max(h.quand) from public.devis_historique h where h.devis_id = p_devis), v_devis.created_at) + interval '1 second',
      p_jour::timestamp at time zone 'Africa/Algiers'
    ) end,
    'negociation',
    (select max(v.numero) from public.devis_versions v where v.devis_id = p_devis),
    jsonb_strip_nulls(jsonb_build_object(
      'demande', btrim(p_demande),
      'montant', p_montant,
      'heure', case when p_jour = v_jour then null else false end,
      'jour', case when p_jour = v_jour then null else p_jour end
    ))
  );
  update public.devis set statut = 'negociation' where id = p_devis;
end;
$$;
