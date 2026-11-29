-- Droits d'accès par l'API de données.
-- Seule une personne connectée (rôle « authenticated ») accède aux tables, aux vues et aux fonctions de Rubis ;
-- les règles RLS limitent ensuite chacun à ses propres lignes. Un visiteur non connecté (« anon ») n'a accès à rien.
-- Ces droits sont écrits ici pour ne pas dépendre des droits accordés par défaut, qui changent d'un projet Supabase à l'autre.

revoke all on table
  public.profil, public.clients, public.services, public.service_elements,
  public.devis, public.devis_lignes, public.devis_annuels,
  public.factures, public.facture_lignes, public.paiements,
  public.abonnements, public.abonnement_elements, public.frais, public.declarations,
  public.devis_vue, public.factures_vue, public.paiements_vue, public.abonnements_vue
from anon;

grant select, insert, update, delete on table
  public.profil, public.clients, public.services, public.service_elements,
  public.devis, public.devis_lignes, public.devis_annuels,
  public.factures, public.facture_lignes, public.paiements,
  public.abonnements, public.abonnement_elements, public.frais, public.declarations
to authenticated;

grant select on table public.devis_vue, public.factures_vue, public.paiements_vue, public.abonnements_vue to authenticated;

revoke execute on function
  public.prendre_numero(text),
  public.enregistrer_devis(uuid, jsonb, jsonb, jsonb),
  public.creer_facture(jsonb, jsonb),
  public.accepter_devis(uuid),
  public.facturer_abonnement(uuid, date, date, text)
from public, anon;

grant execute on function
  public.prendre_numero(text),
  public.enregistrer_devis(uuid, jsonb, jsonb, jsonb),
  public.creer_facture(jsonb, jsonb),
  public.accepter_devis(uuid),
  public.facturer_abonnement(uuid, date, date, text)
to authenticated;
