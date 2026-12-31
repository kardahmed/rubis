-- LLC, devis (demande d'Ahmad du 31/12/2026, « tout en LLC aussi ») : comme ses factures, en dollars ou en euros, en anglais,
-- avec leur propre série de numéros (QUO 2026-001…). Un brouillon n'a pas de numéro ; à l'envoi il prend le suivant, sans trou.
-- Envoyé, il ne change plus, sauf sa décision (accepté ou refusé) et la facture qui en est tirée.
begin;

alter table public.llc add column if not exists prefixe_devis text not null default ('QUO ' || to_char(now(), 'YYYY') || '-');
alter table public.llc add column if not exists prochain_devis integer not null default 1;
alter table public.llc drop constraint if exists llc_prefixe_devis_check;
alter table public.llc add constraint llc_prefixe_devis_check check (char_length(prefixe_devis) between 1 and 20);
alter table public.llc drop constraint if exists llc_prochain_devis_check;
alter table public.llc add constraint llc_prochain_devis_check check (prochain_devis between 1 and 999999);

create table if not exists public.llc_devis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null references public.llc_clients (id) on delete restrict,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'envoye', 'accepte', 'refuse')),
  numero text check (char_length(numero) <= 40),
  date date not null default current_date,
  validite date not null default (current_date + 30),
  devise text not null default 'USD' check (devise in ('USD', 'EUR')),
  objet text not null default '' check (char_length(objet) <= 240),
  remise_type text check (remise_type in ('pct', 'montant')),
  remise_valeur numeric(14, 2) not null default 0 check (remise_valeur >= 0),
  -- La facture tirée du devis accepté.
  facture_id uuid references public.llc_factures (id) on delete set null,
  envoye_le timestamptz,
  created_at timestamptz not null default now(),
  constraint llc_devis_numero_statut check ((statut = 'brouillon') = (numero is null)),
  constraint llc_devis_validite check (validite >= date)
);
create unique index if not exists llc_devis_numero on public.llc_devis (user_id, numero) where numero is not null;
create index if not exists llc_devis_user on public.llc_devis (user_id, date desc);

create table if not exists public.llc_devis_lignes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  devis_id uuid not null references public.llc_devis (id) on delete cascade,
  position integer not null default 0,
  designation text not null check (char_length(designation) between 1 and 240),
  detail text not null default '' check (char_length(detail) <= 240),
  quantite numeric(12, 2) not null default 1 check (quantite > 0),
  prix numeric(14, 2) not null default 0 check (prix >= 0)
);
create index if not exists llc_devis_lignes_devis on public.llc_devis_lignes (devis_id, position);

alter table public.llc_devis enable row level security;
drop policy if exists "proprietaire" on public.llc_devis;
create policy "proprietaire" on public.llc_devis for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_devis;
create policy "sauf_clients" on public.llc_devis as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_devis from anon, authenticated;
grant select, insert, update, delete on table public.llc_devis to authenticated;

alter table public.llc_devis_lignes enable row level security;
drop policy if exists "proprietaire" on public.llc_devis_lignes;
create policy "proprietaire" on public.llc_devis_lignes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.llc_devis_lignes;
create policy "sauf_clients" on public.llc_devis_lignes as restrictive for all to authenticated
  using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.llc_devis_lignes from anon, authenticated;
grant select, insert, update, delete on table public.llc_devis_lignes to authenticated;

-- Un devis vise un client de la même personne. Seul un brouillon se supprime ; envoyé, seuls sa décision et sa facture changent.
create or replace function public.llc_devis_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.statut <> 'brouillon' then
      raise exception 'devis envoyé : il ne se supprime plus';
    end if;
    return old;
  end if;
  if not exists (select 1 from public.llc_clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'client introuvable';
  end if;
  if new.facture_id is not null and not exists (select 1 from public.llc_factures f where f.id = new.facture_id and f.user_id = new.user_id) then
    raise exception 'facture introuvable';
  end if;
  if tg_op = 'UPDATE' and old.statut <> 'brouillon' and (
    new.numero, new.client_id, new.date, new.validite, new.devise, new.objet, new.remise_type, new.remise_valeur, new.user_id, new.envoye_le
  ) is distinct from (
    old.numero, old.client_id, old.date, old.validite, old.devise, old.objet, old.remise_type, old.remise_valeur, old.user_id, old.envoye_le
  ) then
    raise exception 'devis envoyé : seuls sa décision et sa facture changent';
  end if;
  if tg_op = 'UPDATE' and old.statut <> 'brouillon' and new.statut = 'brouillon' then
    raise exception 'devis envoyé : il ne redevient pas un brouillon';
  end if;
  return new;
end;
$$;
drop trigger if exists llc_devis_controle on public.llc_devis;
create trigger llc_devis_controle before insert or update or delete on public.llc_devis
  for each row execute function public.llc_devis_verifier();

-- Les lignes ne bougent que sur un brouillon de la même personne.
create or replace function public.llc_devis_lignes_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ligne public.llc_devis_lignes;
begin
  v_ligne := case when tg_op = 'DELETE' then old else new end;
  if not exists (select 1 from public.llc_devis d where d.id = v_ligne.devis_id and d.user_id = v_ligne.user_id and d.statut = 'brouillon') then
    if tg_op = 'DELETE' and not exists (select 1 from public.llc_devis d where d.id = v_ligne.devis_id) then
      return old;
    end if;
    raise exception 'devis envoyé ou introuvable : ses lignes ne changent plus';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists llc_devis_lignes_controle on public.llc_devis_lignes;
create trigger llc_devis_lignes_controle before insert or update or delete on public.llc_devis_lignes
  for each row execute function public.llc_devis_lignes_verifier();

-- Envoyer : le numéro suivant de la série des devis de la LLC, sans trou (« QUO 2026- » + 007).
create or replace function public.llc_envoyer_devis(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_devis public.llc_devis;
  v_prefixe text;
  v_numero integer;
  v_texte text;
begin
  select * into v_devis from public.llc_devis where id = p_id and user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'devis introuvable';
  end if;
  if v_devis.statut <> 'brouillon' then
    raise exception 'devis déjà envoyé';
  end if;
  if not exists (select 1 from public.llc_devis_lignes l where l.devis_id = p_id) then
    raise exception 'devis sans ligne';
  end if;
  update public.llc set prochain_devis = prochain_devis + 1
    where user_id = (select auth.uid())
    returning prefixe_devis, prochain_devis - 1 into v_prefixe, v_numero;
  if v_numero is null then
    raise exception 'informations de la LLC manquantes';
  end if;
  v_texte := v_prefixe || lpad(v_numero::text, 3, '0');
  update public.llc_devis set statut = 'envoye', numero = v_texte, envoye_le = now() where id = p_id;
  return v_texte;
end;
$$;
revoke all on function public.llc_envoyer_devis(uuid) from public, anon;
grant execute on function public.llc_envoyer_devis(uuid) to authenticated;

commit;
