-- Nigrou analyste, lot 3 (maquette validée par Ahmad le 16/12/2026) : ce que Nigrou sait des plateformes et des comptes d'Ahmad.
-- Chaque connaissance a sa preuve (officiel : la plateforme l'écrit ; observe : des agences ou la presse le disent ;
-- toi : ses chiffres ou ses tests le montrent), sa source, sa date et son état. Nigrou ne se sert que de ce qui est validé.
create table if not exists public.nigrou_connaissances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plateforme text not null default 'meta' check (plateforme in ('meta', 'google', 'tiktok', 'snapchat', 'linkedin', 'toutes')),
  titre text not null check (char_length(titre) between 1 and 160),
  -- « Ce que Nigrou sait », en une ou deux phrases.
  phrase text not null check (char_length(phrase) between 1 and 500),
  preuve text not null check (preuve in ('officiel', 'observe', 'toi')),
  etat text not null default 'valider' check (etat in ('valider', 'validee', 'refusee', 'perimee')),
  source_nom text not null default '' check (char_length(source_nom) <= 200),
  source_date text not null default '' check (char_length(source_date) <= 60),
  source_url text not null default '' check (source_url = '' or source_url ~ '^https://'),
  -- Ce que dit la source ; ce que ça change pour ses campagnes ; ce que ça ne dit pas (avec la source qui nuance) ; ce que Nigrou en fera.
  dit text not null default '' check (char_length(dit) <= 2000),
  change text not null default '' check (char_length(change) <= 2000),
  ne_dit_pas text not null default '' check (char_length(ne_dit_pas) <= 2000),
  contre_nom text not null default '' check (char_length(contre_nom) <= 200),
  contre_url text not null default '' check (contre_url = '' or contre_url ~ '^https://'),
  usage text not null default '' check (char_length(usage) <= 2000),
  -- D'où elle vient : les connaissances de départ, une source ajoutée, la relecture du lundi, un test terminé.
  origine text not null default 'source' check (origine in ('depart', 'source', 'lundi', 'test')),
  rang integer not null default 0,
  remplacee_par uuid references public.nigrou_connaissances (id) on delete set null,
  cree_le timestamptz not null default now(),
  decidee_le timestamptz
);
create index if not exists nigrou_connaissances_etat on public.nigrou_connaissances (user_id, etat, cree_le desc);
alter table public.nigrou_connaissances enable row level security;
drop policy if exists "proprietaire" on public.nigrou_connaissances;
create policy "proprietaire" on public.nigrou_connaissances for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "sauf_clients" on public.nigrou_connaissances;
create policy "sauf_clients" on public.nigrou_connaissances as restrictive for all to authenticated using (not (select public.est_client())) with check (not (select public.est_client()));
revoke all on table public.nigrou_connaissances from anon, authenticated;
grant select, insert, update, delete on table public.nigrou_connaissances to authenticated;
grant all on table public.nigrou_connaissances to service_role;

-- Les connaissances de départ : celles de la maquette, sources relues le 16/12/2026. Toutes « À valider » : Ahmad n'a rien validé.
-- Pour chaque compte qui a relié Meta, une seule fois.
insert into public.nigrou_connaissances (user_id, rang, titre, phrase, preuve, source_nom, source_date, source_url, dit, change, ne_dit_pas, contre_nom, contre_url, usage, origine)
select m.user_id, g.rang, g.titre, g.phrase, g.preuve, g.source_nom, g.source_date, g.source_url, g.dit, g.change, g.ne_dit_pas, g.contre_nom, g.contre_url, g.usage, 'depart'
from (select distinct user_id from public.meta_comptes) m
cross join (values
    (1, 'Nouvelle version d’Andromeda', 'Nouvelle version d’Andromeda : chaque pub éligible est notée. Meta annonce + 2,4 % de conversions sur Facebook depuis 2025.', 'officiel', 'Engineering at Meta', '28 oct. 2026', 'https://engineering.fb.com/2026/10/28/ml-applications/meta-andromeda-next-gen-ads-retrieval-gpu-co-design/', 'Le moteur qui choisit les pubs candidates note maintenant chaque pub éligible, à plus d’un milliard de pubs par seconde. Meta annonce + 2,4 % de conversions sur Facebook depuis 2025.', 'Rien à régler de ton côté. Meta dit que le gain arrive tout seul.', 'Rien sur le nombre de créatifs à mettre, ni sur la structure des campagnes. Le + 2,4 % est mesuré par Meta lui-même : personne d’autre ne l’a vérifié.', 'ContentGrip, oct. 2026', 'https://www.contentgrip.com/meta-andromeda-ad-retrieval-billion/', 'Je ne change aucun conseil avec cette nouveauté.'),
    (2, 'Pubs presque identiques', 'Des pubs presque identiques compteraient comme une seule.', 'observe', 'Presse et agences : Marketing Brew, Motion', '2026', 'https://www.marketingbrew.com/stories/meta-ad-creative-diversification-best-practices-advertiser-approach', 'Des agences disent que Meta regroupe les créatifs qui se ressemblent et les traite comme un seul. Marketing Brew rapporte que des annonceurs reçoivent le conseil de varier les accroches, les visuels et les messages.', 'Deux versions d’une même pub ne valent peut-être pas deux idées. À vérifier par un test chez toi.', 'Meta ne dit pas comment ses modèles traitent chaque créatif, ni à partir de quelle ressemblance deux pubs seraient regroupées. Aucun chiffre officiel.', '', '', 'Je le donne comme une piste, jamais comme une règle, tant qu’un de tes tests ne l’a pas montré.'),
    (3, 'Appels de 20 secondes et d’une minute', 'Pour les pubs d’appel, ton compte reçoit aussi les appels de 20 secondes et d’une minute.', 'toi', 'Tes données · Benzamia : 166 et 87 sur 594 appels', '16/12/2026', '', 'Sur les campagnes d’appels de Benzamia (BC 202523412), Meta a compté 594 appels lancés, dont 166 d’au moins 20 secondes et 87 d’au moins une minute.', 'Un appel lancé n’est pas un appel parlé. Le coût de l’appel d’une minute dit mieux ce que vaut une pub d’appel.', 'Ces durées sont des estimations de Meta. Elles ne disent pas pourquoi un appel n’a pas duré.', '', '', 'Pour une campagne d’appels, je juge d’abord sur le coût de l’appel d’une minute.'),
    (4, 'Andromeda trie avant le classement', 'Andromeda trie d’abord : de dizaines de millions de pubs à quelques milliers, avant le classement.', 'officiel', 'Engineering at Meta', '2 déc. 2024', 'https://engineering.fb.com/2024/12/02/production-engineering/meta-andromeda-advantage-automation-next-gen-personalized-ads-retrieval-engine/', 'Andromeda est l’étape qui choisit les pubs candidates pour une personne : il passe de dizaines de millions de pubs à quelques milliers, que l’étape suivante classe.', 'Avant d’entrer aux enchères, une pub doit d’abord être retenue par ce tri.', 'Rien sur la façon d’écrire ou de monter une pub pour être retenue.', '', '', 'Je m’en sers pour expliquer, pas pour conseiller un réglage.'),
    (5, 'Phase d’apprentissage', 'Un ensemble apprend avec environ 50 résultats en 7 jours. Une grosse modification relance l’apprentissage.', 'officiel', 'Aide Meta Business · À propos de la phase d’apprentissage', 'relue le 16/12/2026', 'https://www.facebook.com/business/help/112167992830700', 'Meta dit qu’un ensemble sort de la phase d’apprentissage quand ses résultats se stabilisent, en général après environ 50 résultats dans les 7 jours qui suivent sa dernière grosse modification.', 'Pendant l’apprentissage, les résultats sont moins stables et le coût par résultat est souvent plus haut.', '50 est un ordre de grandeur, pas un seuil garanti : un annonceur a vu Meta afficher 10 résultats en 3 jours pendant quelques mois. Je n’ai pas pu ouvrir la page de Meta moi-même le 16/12/2026 : ce texte vient de sites qui la citent.', 'Jon Loomer, sur le seuil de 10 ou 50', 'https://www.jonloomer.com/learning-phase/', 'Tant qu’un ensemble n’a pas environ 50 résultats sur 7 jours, je dis qu’il apprend encore et je ne conclus pas.'),
    (6, 'Varier les créatifs', 'Meta recommande de varier les créatifs, par concept et par format.', 'officiel', 'Meta Blueprint · formation sur les créatifs', 'relue le 16/12/2026', 'https://agencies.facebookblueprint.com/student/activity/707402', 'Meta enseigne la diversification des créatifs : varier les formats, les visuels et les messages dans tes ensembles. C’est une des cinq pratiques qu’il appelle « Performance 5 ».', 'Plusieurs idées vraiment différentes dans un ensemble, pas plusieurs versions d’une même pub.', 'Elle ne dit pas comment Meta juge que deux créatifs sont différents.', '', '', 'Quand une seule pub prend presque toute la dépense d’un ensemble, je propose de nouveaux concepts, pas des variantes.'),
    (7, 'Résultats par wilaya', 'Par wilaya, Meta ne donne ni les appels, ni les conversations, ni les prospects du pixel.', 'toi', 'Tes données · 740 lignes d’appels par wilaya, aucun résultat', '16/12/2026', '', 'Dans tes comptes, la répartition par wilaya ne donne des résultats que pour la couverture, les interactions avec la publication et les clics sur le lien. Sur 740 lignes d’appels par wilaya, aucune n’a de résultat.', 'Pour savoir d’où viennent les appels, il faut le demander au client, ou séparer les wilayas en ensembles.', 'Ce n’est pas écrit par Meta : c’est ce que tes données montrent aujourd’hui.', '', '', 'Je compare les wilayas en clics, jamais en appels.')
) as g (rang, titre, phrase, preuve, source_nom, source_date, source_url, dit, change, ne_dit_pas, contre_nom, contre_url, usage)
where not exists (select 1 from public.nigrou_connaissances k where k.user_id = m.user_id and k.origine = 'depart');
