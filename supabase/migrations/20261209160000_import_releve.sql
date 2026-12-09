-- Import des relevés (09/12/2026) : le compte est reconnu par son numéro, chaque ligne gardée une seule fois,
-- les montants gardent leur devise, la rémunération de la banque devient une sortie Sadaka.
alter table public.comptes add column if not exists numero text not null default '';
alter table public.depenses add column if not exists devise text not null default 'DZD';
alter table public.depenses drop constraint if exists depenses_devise;
alter table public.depenses add constraint depenses_devise check (devise in ('DZD', 'USD', 'EUR'));
alter table public.depenses add column if not exists compte_id uuid references public.comptes (id) on delete set null;
alter table public.mouvements add column if not exists ref_releve text;
create unique index if not exists mouvements_ref_releve on public.mouvements (user_id, de, ref_releve) where ref_releve is not null;

update public.comptes set numero = '2513853400' where nom = 'Compte USD' and numero = '';
update public.comptes set numero = '2513852976' where nom = 'Compte EUR' and numero = '';
select nom, numero from public.comptes order by created_at;
