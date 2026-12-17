'use server'

import { createHash, randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireClient, lireProfil } from '@/lib/donnees'
import { origineSite } from '@/lib/donnees-drive'
import { emailRapport, envoyerEmail } from '@/lib/email'
import { periodeDe } from '@/lib/periodes'
import { direPeriode } from '@/lib/rapport'
import { utilisateur } from '@/lib/supabase/server'

// Un lien vers le rapport d'un client : le jeton ne part qu'une fois ; la base n'en garde que l'empreinte. La période est
// figée en dates.
async function creerLien(supabase: SupabaseClient, client: string, cle: string, du: string, au: string) {
  const periode = periodeDe(cle, du || undefined, au || undefined)
  const jeton = randomBytes(24).toString('base64url')
  const empreinte = createHash('sha256').update(jeton).digest('hex')
  const { error } = await supabase.from('rapports_liens').insert({ client_id: client, empreinte, du: periode.depuis, au: periode.jusqua })
  return error ? null : { jeton, empreinte, periode }
}

// Le lien du rapport d'un client (onglet « Rapport », maquette validée le 17/12/2026) : il ouvre son rapport sans compte.
export async function lienRapport(client: string, cle: string, du: string, au: string): Promise<{ jeton: string } | { probleme: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { probleme: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  if (!estIdentifiant(client)) return { probleme: 'Ce client est introuvable.' }
  const l = await creerLien(supabase, client, cle, du, au)
  return l ? { jeton: l.jeton } : { probleme: 'Le lien n’a pas pu être créé. Réessaie.' }
}

// Le rapport par e-mail (même maquette) : son lien part à l'adresse du client, depuis Rubis, au nom de mon agence ; il répond
// à mon adresse. Si l'e-mail ne part pas, le lien est retiré.
export async function envoyerRapport(client: string, cle: string, du: string, au: string): Promise<{ envoye: string } | { probleme: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { probleme: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const fiche = estIdentifiant(client) ? await lireClient(client) : null
  if (!fiche) return { probleme: 'Ce client est introuvable.' }
  const a = fiche.email.trim()
  if (!a) return { probleme: 'Ce client n’a pas d’e-mail : ajoute-le dans ses informations.' }
  const l = await creerLien(supabase, fiche.id, cle, du, au)
  if (!l) return { probleme: 'Le lien n’a pas pu être créé. Réessaie.' }
  const [profil, origine] = await Promise.all([lireProfil(), origineSite()])
  const m = emailRapport(`${origine}/r/${l.jeton}`, profil.nom, direPeriode(l.periode, aujourdhui()))
  const echec = await envoyerEmail({ a, sujet: m.sujet, texte: m.texte, html: m.html, nom: profil.nom || undefined, repondreA: profil.email || undefined })
  if (!echec) return { envoye: a }
  await supabase.from('rapports_liens').delete().eq('empreinte', l.empreinte)
  return { probleme: `L’e-mail n’est pas parti : ${echec}.` }
}
