import { lireClient } from './donnees'
import type { createClient } from './supabase/server'

// La cloche d'une agence partenaire : je la préviens de ce qui touche un de ses clients (plan, demandes, campagnes, créatifs,
// bons de commande, résultats, accès). Rien pour un client qui n'est pas celui d'une agence. Jamais de compte, de coût ni de dollars.
type Supabase = Awaited<ReturnType<typeof createClient>>
export async function notifier(supabase: Supabase, clientId: string, n: { titre: string; detail?: string; lien?: string }) {
  const client = await lireClient(clientId)
  if (!client?.agence_id) return
  const lien = n.lien && /^\/espace(\/[\w/-]*)?$/.test(n.lien) ? n.lien : `/espace/clients/${client.id}`
  await supabase.from('notifications').insert({ agence_id: client.agence_id, client_id: client.id, titre: n.titre.slice(0, 120), detail: (n.detail ?? '').slice(0, 600), lien })
}
