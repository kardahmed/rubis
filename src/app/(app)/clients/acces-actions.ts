'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { PLATEFORMES } from '@/lib/ads'
import { ELEMENTS, nomElement } from '@/lib/acces-clients'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireClient, lireProfil, listerAcces } from '@/lib/donnees'
import { agenceDe, ficheAcces, lireAccesClient, majPlateformes, noterAcces, verifierClient } from '@/lib/donnees-acces'
import { origineSite } from '@/lib/donnees-drive'
import { emailAcces, emailPret, envoyerEmail } from '@/lib/email'
import { utilisateur } from '@/lib/supabase/server'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const ECHEC = 'La demande n’a pas pu être enregistrée. Réessaie.'

export type Demande = { client: string; elements: string[]; message: string; canal: 'copie' | 'email' | 'whatsapp' }

// Prépare le lien d'un client : ce que je lui demande, mon message, et un lien qui reste le même d'une fois à l'autre.
// « email » : Rubis l'envoie à l'adresse du client ; « copie » et « whatsapp » : je l'envoie moi-même.
export async function demanderAcces(d: Demande): Promise<{ erreur: string } | { lien: string; envoye?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  // Un groupe : ses accès sont demandés une seule fois, en son nom.
  const fiche = await ficheAcces(String(d?.client ?? ''))
  const client = fiche?.client
  if (!fiche || !client || client.type === 'agence' || client.agence_id) return { erreur: 'Ce client est introuvable.' }
  const voulus = Object.entries(ELEMENTS).flatMap(([plateforme, l]) => l.filter(([e]) => Array.isArray(d.elements) && d.elements.includes(`${plateforme}/${e}`)).map(([element]) => ({ plateforme, element })))
  if (!voulus.length) return { erreur: 'Coche au moins un accès à demander.' }
  const message = String(d.message ?? '').trim().slice(0, 1500)
  if (!message) return { erreur: 'Écris le message qui accompagne le lien.' }
  if (d.canal === 'email' && !fiche.email) return { erreur: 'Ce client n’a pas d’adresse e-mail dans sa fiche.' }
  if (d.canal === 'email' && !emailPret()) return { erreur: 'L’envoi d’e-mails n’est pas branché.' }

  const [avant, plateformes, profil] = await Promise.all([lireAccesClient(client.id), listerAcces(client.id), lireProfil()])
  const infos = { ...avant.lien?.infos, agence: agenceDe(profil), nom: fiche.nom }
  const jeton = avant.lien?.jeton ?? randomBytes(24).toString('base64url')
  const jour = aujourdhui()
  const { error } = avant.lien
    ? await supabase.from('acces_liens').update({ message, infos }).eq('client_id', client.id)
    : await supabase.from('acces_liens').insert({ client_id: client.id, jeton, message, infos })
  if (error) return { erreur: ECHEC }

  const neufs = voulus.filter((v) => !avant.elements.some((e) => e.plateforme === v.plateforme && e.element === v.element))
  const retires = avant.elements.filter((e) => !voulus.some((v) => v.plateforme === e.plateforme && v.element === e.element))
  // Une plateforme déjà confirmée « Accès reçu » avant ce lien le reste.
  if (neufs.length) {
    const { error: e } = await supabase
      .from('acces_elements')
      .insert(neufs.map((v) => ({ client_id: client.id, ...v, demande_le: jour, recu_le: avant.elements.some((x) => x.plateforme === v.plateforme) ? null : (plateformes.find((p) => p.plateforme === v.plateforme)?.recu_le ?? null) })))
    if (e) return { erreur: ECHEC }
  }
  for (const r of retires) await supabase.from('acces_elements').delete().match({ client_id: client.id, plateforme: r.plateforme, element: r.element })
  // Les plateformes demandées de sa fiche suivent : ce sont celles que son espace lui montre.
  await supabase.from('clients').update({ plateformes: PLATEFORMES.filter((p) => voulus.some((v) => v.plateforme === p)) }).eq('id', client.id)
  await majPlateformes(supabase, client.id)

  const lien = `${await origineSite()}/acces/${jeton}`
  if (d.canal === 'email') {
    const m = emailAcces(lien, profil.nom, message)
    const echec = await envoyerEmail({ a: fiche.email, sujet: m.sujet, texte: m.texte, html: m.html, nom: profil.nom || undefined, repondreA: profil.email || undefined })
    if (echec) return { erreur: `L’e-mail n’est pas parti (${echec}). Copie le lien et envoie-le toi-même.` }
  }
  await supabase.from('acces_liens').update({ envoye_le: new Date().toISOString() }).eq('client_id', client.id)
  await noterAcces(supabase, client.id, d.canal === 'email' ? `Lien envoyé par e-mail à ${fiche.email}` : d.canal === 'whatsapp' ? 'Lien ouvert dans WhatsApp, à envoyer' : 'Lien copié')
  revalidatePath('/clients', 'layout')
  return d.canal === 'email' ? { lien, envoye: fiche.email } : { lien }
}

// « Relancer » : le message s'ouvre dans WhatsApp ; la date de la relance se note.
export async function noterRelance(clientId: string) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi || !estIdentifiant(clientId)) return
  await supabase.from('acces_liens').update({ relance_le: new Date().toISOString() }).eq('client_id', clientId)
  await noterAcces(supabase, clientId, 'Relance ouverte dans WhatsApp')
  revalidatePath('/clients', 'layout')
}

export async function verifierMaintenant(formData: FormData) {
  const { id: moi } = await utilisateur()
  // La lecture passe par mes règles : je ne vérifie que mes clients.
  const client = await lireClient(String(formData.get('id') ?? ''))
  if (!moi || !client) return
  await verifierClient(client.id).catch(() => 0)
  revalidatePath('/clients', 'layout')
}

// « Je l'ai reçu » pour ce que Rubis ne peut pas vérifier, le retour en arrière, et « Débloqué ».
export async function confirmerElement(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const clientId = String(formData.get('id') ?? '')
  if (!moi || !estIdentifiant(clientId)) return
  const action = String(formData.get('action') ?? '')
  if (action === 'debloquer') {
    await supabase.from('acces_liens').update({ blocage: '', blocage_detail: '', appel_le: null }).eq('client_id', clientId)
    await noterAcces(supabase, clientId, 'Débloqué')
  } else {
    const plateforme = String(formData.get('plateforme') ?? '')
    const element = String(formData.get('element') ?? '')
    if (!ELEMENTS[plateforme]?.some(([e]) => e === element)) return
    const recu = action === 'recu'
    const { data, error } = await supabase
      .from('acces_elements')
      .update({ recu_le: recu ? aujourdhui() : null, auto: false, ...(recu ? {} : { sans: false, fait_le: null }) })
      .match({ client_id: clientId, plateforme, element })
      .select('element')
    if (error || !data?.length) return
    await noterAcces(supabase, clientId, `${nomElement(plateforme, element)} ${plateforme} ${recu ? 'reçu, confirmé par toi' : 'remis à faire'}`)
    await majPlateformes(supabase, clientId)
  }
  revalidatePath('/clients', 'layout')
}
