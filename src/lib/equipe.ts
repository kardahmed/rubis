import { createHash, randomBytes } from 'node:crypto'
import { headers } from 'next/headers'
import { emailInvitationMembre, emailPret, envoyerEmail } from './email'
import { estIdentifiant } from './donnees'
import { texte } from './format'
import { adminClient } from './supabase/admin'

// L'équipe d'une agence (maquette validée le 27/12/2026). Ses project managers ont chacun leur compte, marqué « client »
// comme celui de l'agence : la base ne leur montre que les clients qui leur sont confiés. Ces fonctions écrivent avec la clé
// secrète : elles ne s'appellent que depuis une action serveur qui a d'abord vérifié qui agit (le propriétaire de l'agence,
// dans son espace, ou moi, dans Rubis). « ton » : « vous » dans l'espace de l'agence, « tu » dans Rubis.

// Durée de vie d'un lien d'invitation, comme celle d'un client.
const JOURS = 7

export type Ton = 'vous' | 'tu'
const dire = (ton: Ton, vous: string, tu: string) => (ton === 'vous' ? vous : tu)

// envoye : l'adresse à qui l'e-mail est parti. echec : pourquoi il n'est pas parti (le lien reste à copier).
export type EtatEquipe = { erreur?: string; lien?: string; envoye?: string; echec?: string; valeurs?: Record<string, string> }

// L'agence et son espace : son gérant (moi), le nom de son propriétaire et l'adresse de connexion de son espace.
export type AgenceEquipe = { id: string; nom: string; gerant: string; proprietaire: string; email: string }
export async function lireAgenceEquipe(agenceId: string): Promise<AgenceEquipe | null> {
  if (!estIdentifiant(agenceId)) return null
  const admin = adminClient()
  const [espace, client] = await Promise.all([
    admin.from('espaces').select('gerant,email').eq('client_id', agenceId).maybeSingle(),
    admin.from('clients').select('id,nom,contact,type').eq('id', agenceId).maybeSingle(),
  ])
  const e = espace.data as { gerant: string; email: string } | null
  const c = client.data as { id: string; nom: string; contact: string | null; type: string } | null
  if (!e || !c || c.type !== 'agence') return null
  return { id: c.id, nom: c.nom, gerant: e.gerant, proprietaire: (c.contact ?? '').trim() || c.nom, email: e.email }
}

// Le nom, l'adresse et les clients cochés d'un project manager à inviter.
export function saisieMembre(formData: FormData, ton: Ton): { nom: string; email: string; clients: string[] } | { erreur: string } {
  const nom = texte(formData.get('nom'), 120).replace(/\s+/g, ' ')
  const email = texte(formData.get('email'), 254).toLowerCase()
  if (!nom) return { erreur: dire(ton, 'Indiquez son nom.', 'Indique son nom.') }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erreur: dire(ton, 'Indiquez une adresse e-mail valable.', 'Indique une adresse e-mail valable.') }
  const clients = [...new Set(formData.getAll('client').map(String).filter(estIdentifiant))]
  return { nom, email, clients }
}

// L'adresse du site vient du navigateur (en-tête « origin ») ; à défaut, de l'hôte demandé.
async function origine() {
  const entetes = await headers()
  const hote = entetes.get('x-forwarded-host') ?? entetes.get('host')
  return entetes.get('origin') ?? (hote ? `https://${hote}` : '')
}

// Un lien neuf : le jeton part dans le lien, la base n'en garde que l'empreinte.
function nouveauLien() {
  const jeton = randomBytes(32).toString('base64url')
  return { jeton, empreinte: createHash('sha256').update(jeton).digest('hex'), jusqua: new Date(Date.now() + JOURS * 86400000).toISOString() }
}

// L'invitation part par e-mail au nom de l'agence ; le project manager répond à l'adresse de son propriétaire.
async function envoyer(agence: AgenceEquipe, a: string, nom: string, jeton: string): Promise<EtatEquipe> {
  const lien = `${await origine()}/invitation/${jeton}`
  if (!emailPret()) return { lien, echec: 'envoi d’e-mails indisponible' }
  const m = emailInvitationMembre(lien, agence.nom, agence.proprietaire, nom)
  const echec = await envoyerEmail({ a, sujet: m.sujet, texte: m.texte, html: m.html, nom: agence.nom, repondreA: agence.email || undefined })
  return echec ? { lien, echec } : { lien, envoye: a }
}

// Invite un project manager : son compte, sa place dans l'équipe, les clients cochés qui lui sont confiés, puis l'e-mail.
export async function inviterMembre(agence: AgenceEquipe, saisie: { nom: string; email: string; clients: string[] }, ton: Ton): Promise<EtatEquipe> {
  const admin = adminClient()
  const { data, error } = await admin.auth.admin.createUser({ email: saisie.email, email_confirm: true, app_metadata: { rubis: 'client' } })
  if (error || !data.user)
    return {
      erreur: /already|registered|exists/i.test(error?.message ?? '')
        ? dire(ton, 'Cette adresse e-mail a déjà un compte. Donnez une autre adresse.', 'Cette adresse e-mail a déjà un compte. Donne une autre adresse.')
        : dire(ton, 'Le compte n’a pas pu être créé. Réessayez.', 'Le compte n’a pas pu être créé. Réessaie.'),
    }
  const { jeton, empreinte, jusqua } = nouveauLien()
  const { data: membre, error: ajout } = await admin
    .from('espace_membres')
    .insert({ agence_id: agence.id, gerant: agence.gerant, user_id: data.user.id, nom: saisie.nom, email: saisie.email, jeton: empreinte, jeton_jusqua: jusqua })
    .select('id')
    .single()
  if (ajout || !membre) {
    await admin.auth.admin.deleteUser(data.user.id)
    return { erreur: dire(ton, 'Le project manager n’a pas pu rejoindre l’équipe. Réessayez.', 'Le project manager n’a pas pu rejoindre l’équipe. Réessaie.') }
  }
  // Seulement des clients de cette agence (la base vérifie aussi que le project manager est de son équipe).
  if (saisie.clients.length) await admin.from('clients').update({ pm_id: (membre as { id: string }).id }).eq('agence_id', agence.id).in('id', saisie.clients)
  return envoyer(agence, saisie.email, saisie.nom, jeton)
}

// Un lien neuf pour un project manager de l'équipe : l'ancien ne marche plus.
export async function renvoyerInvitation(agence: AgenceEquipe, membreId: string, ton: Ton): Promise<EtatEquipe> {
  if (!estIdentifiant(membreId)) return { erreur: dire(ton, 'Ce membre est introuvable.', 'Ce membre est introuvable.') }
  const { jeton, empreinte, jusqua } = nouveauLien()
  const { data, error } = await adminClient()
    .from('espace_membres')
    .update({ jeton: empreinte, jeton_jusqua: jusqua, invite_le: new Date().toISOString() })
    .eq('id', membreId)
    .eq('agence_id', agence.id)
    .select('nom,email')
    .maybeSingle()
  const m = data as { nom: string; email: string } | null
  if (error || !m) return { erreur: dire(ton, 'Le lien n’a pas pu être créé. Réessayez.', 'Le lien n’a pas pu être créé. Réessaie.') }
  return envoyer(agence, m.email, m.nom, jeton)
}

// Retire un project manager : son compte est supprimé, ses clients reviennent au propriétaire de l'agence.
export async function retirerMembre(agence: AgenceEquipe, membreId: string): Promise<boolean> {
  if (!estIdentifiant(membreId)) return false
  const admin = adminClient()
  const { data } = await admin.from('espace_membres').select('user_id').eq('id', membreId).eq('agence_id', agence.id).maybeSingle()
  const m = data as { user_id: string } | null
  if (!m) return false
  const { error } = await admin.auth.admin.deleteUser(m.user_id)
  return !error
}
