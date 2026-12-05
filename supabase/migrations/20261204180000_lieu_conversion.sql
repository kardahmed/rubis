-- Comme dans Meta : la campagne garde son lieu de conversion (Site Web, WhatsApp…).
-- Son « objectif » devient la clé de coût « Objectif de campagne · Objectif de performance ».
alter table public.campagnes add column if not exists lieu text not null default '';

-- Le coût « Appels WhatsApp » réglé avant devient « Interactions · Conversations WhatsApp ».
update public.couts_periode set objectif = 'Interactions · Conversations WhatsApp'
where objectif = 'Appels WhatsApp'
  and not exists (
    select 1 from public.couts_periode c2
    where c2.compte_id = couts_periode.compte_id and c2.trimestre = couts_periode.trimestre
      and c2.objectif = 'Interactions · Conversations WhatsApp'
  );
