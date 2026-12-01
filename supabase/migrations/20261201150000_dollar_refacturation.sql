-- Frais et abonnements en dollars, convertis en DA avec mon taux ; refacturation avec frais de transaction et marge.

-- Mes réglages : taux du dollar (vide tant que je ne l'ai pas saisi), frais de transaction et marge en %.
alter table public.profil
  add column taux_dollar numeric(12, 2) check (taux_dollar is null or taux_dollar > 0),
  add column frais_transaction numeric(5, 2) not null default 0 check (frais_transaction between 0 and 100),
  add column marge_refacturation numeric(6, 2) not null default 0 check (marge_refacturation between 0 and 1000);

-- Mes frais : montant à centimes, devise, client concerné, renouvellement automatique chez le fournisseur.
alter table public.frais alter column montant type numeric(12, 2);
alter table public.frais
  add column devise text not null default 'DZD' check (devise in ('DZD', 'USD')),
  add column client_id uuid references public.clients (id) on delete set null,
  add column renouvellement_auto boolean;

-- Éléments d'abonnement : liés à un de mes frais (l'achat vient de là) ou saisis à la main.
-- prix_an vide = prix calculé (achat + frais de transaction + marge).
drop view public.abonnements_vue;
alter table public.abonnement_elements alter column prix_an drop not null;
alter table public.abonnement_elements alter column prix_an drop default;
alter table public.abonnement_elements alter column prix_an type numeric(12, 2);
alter table public.abonnement_elements alter column cout_an type numeric(12, 2);
alter table public.abonnement_elements
  add column devise text not null default 'DZD' check (devise in ('DZD', 'USD')),
  add column frais_id uuid references public.frais (id) on delete set null;

create view public.abonnements_vue with (security_invoker = true) as
select
  a.id, a.user_id, a.client_id, a.devis_id, a.echeance, a.created_at,
  c.nom as client_nom,
  e.elements,
  e.prix,
  e.cout,
  e.sans_taux
from public.abonnements a
join public.clients c on c.id = a.client_id
left join public.profil p on p.user_id = a.user_id
cross join lateral (
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'nom', y.nom, 'frais_id', y.frais_id, 'devise', y.devise, 'prix_an', y.prix_an, 'cout_an', y.cout_an,
      'achat', y.achat, 'transaction', y.transaction, 'prix', y.prix, 'marge', y.prix - y.achat - y.transaction,
      'prix_da', y.prix_da, 'cout_da', y.cout_da
    ) order by y.position), '[]'::jsonb) as elements,
    coalesce(sum(y.prix_da), 0)::bigint as prix,
    coalesce(sum(y.cout_da), 0)::bigint as cout,
    coalesce(bool_or(y.prix_da is null), false) as sans_taux
  from (
    select
      x.nom, x.frais_id, x.prix_an, x.cout_an, x.position, b.devise, b.achat, t.transaction, q.prix,
      case when b.devise = 'USD' then round(q.prix * p.taux_dollar) else round(q.prix) end as prix_da,
      case when b.devise = 'USD' then round((b.achat + t.transaction) * p.taux_dollar) else round(b.achat + t.transaction) end as cout_da
    from public.abonnement_elements x
    left join public.frais f on f.id = x.frais_id
    cross join lateral (
      select coalesce(f.devise, x.devise) as devise,
             coalesce(case f.rythme when 'mensuel' then f.montant * 12 else f.montant end, x.cout_an, 0) as achat
    ) b
    -- Frais de transaction : sur les achats payés en dollars.
    cross join lateral (select case when b.devise = 'USD' then round(b.achat * coalesce(p.frais_transaction, 0) / 100, 2) else 0 end as transaction) t
    cross join lateral (
      select coalesce(x.prix_an, b.achat + t.transaction + round(b.achat * coalesce(p.marge_refacturation, 0) / 100, 2)) as prix
    ) q
    where x.abonnement_id = a.id
  ) y
) e;

revoke all on public.abonnements_vue from anon;
grant select on public.abonnements_vue to authenticated;

-- Facture de renouvellement : une ligne par élément, en DA au taux du jour, puis l'échéance avance d'un an.
create or replace function public.facturer_abonnement(p_id uuid, p_date date, p_echeance date, p_mention text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_abonnement public.abonnements_vue%rowtype;
  v_facture uuid;
begin
  select * into v_abonnement from public.abonnements_vue where id = p_id;
  if v_abonnement.id is null then
    raise exception 'Abonnement introuvable';
  end if;
  if jsonb_array_length(v_abonnement.elements) = 0 then
    raise exception 'Cet abonnement n’a aucun élément';
  end if;
  if v_abonnement.sans_taux then
    raise exception 'Saisis le taux du dollar dans Mes informations';
  end if;

  insert into public.factures (numero, client_id, date, echeance, objet, mention_tva, abonnement_id)
  values (
    public.prendre_numero('facture'), v_abonnement.client_id, p_date, p_echeance,
    'Renouvellement annuel, échéance du ' || to_char(v_abonnement.echeance, 'DD/MM/YYYY'), coalesce(p_mention, ''), p_id
  )
  returning id into v_facture;

  insert into public.facture_lignes (facture_id, designation, description, quantite, unite, prix_unitaire, brut, remise, net, position)
  select v_facture, l.e ->> 'nom', 'Renouvellement pour un an', 1, '',
         (l.e ->> 'prix_da')::integer, (l.e ->> 'prix_da')::integer, 0, (l.e ->> 'prix_da')::integer, (l.n - 1)::integer
  from jsonb_array_elements(v_abonnement.elements) with ordinality as l(e, n);

  update public.abonnements set echeance = (echeance + interval '1 year')::date where id = p_id;
  return v_facture;
end;
$$;
