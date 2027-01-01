'use server'

import { createHash, randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { dossierAuDepart } from '@/lib/donnees-drive'
import type { AgenceLien } from '@/lib/acces-clients'
import { agenceDe, majAgence } from '@/lib/donnees-acces'
import { PLATEFORMES } from '@/lib/ads'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireClient, lireEspace, lireProfil } from '@/lib/donnees'
import { emailInvitation, emailPret, envoyerEmail } from '@/lib/email'
import { saisies, texte } from '@/lib/format'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { notifier } from '@/lib/notifier'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
// Durée de vie d'un lien d'invitation.
const JOURS = 7

// envoye : l'adresse à qui l'e-mail est parti. echec : pourquoi il n'est pas parti (le lien reste à copier).
export type EtatInvitation = { erreur?: string; lien?: string; envoye?: string; echec?: string }

// Invite un client dans son espace : crée son compte (la première fois), puis un lien d'invitation neuf.
// Le lien n'est montré qu'une fois : la base n'en garde que l'empreinte. Un nouveau lien remplace l'ancien.
export async function inviterClient(_: EtatInvitation, formData: FormData): Promise<EtatInvitation> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const client = await lireClient(String(formData.get('id') ?? ''))
  if (!client) return { erreur: 'Ce client est introuvable.' }
  // Le client d'une agence ne voit pas Rubis : c'est son agence qui a un espace.
  if (client.agence_id) return { erreur: 'Ce client est celui d’une agence : il ne voit pas Rubis. C’est son agence qui a un espace.' }
  if (client.acces === false) return { erreur: 'Ce client n’a pas accès à la plateforme : passe son accès à Oui dans « Modifier », puis invite-le.' }
  if (!adminPret()) return { erreur: 'Il manque la clé secrète Supabase dans les variables de l’hébergement (SUPABASE_SECRET_KEY). Sans elle, Rubis ne peut pas créer le compte d’un client.' }

  const espace = await lireEspace(client.id)
  const jeton = randomBytes(32).toString('base64url')
  const empreinte = createHash('sha256').update(jeton).digest('hex')
  const jusqua = new Date(Date.now() + JOURS * 86400000).toISOString()

  // Un seul espace par groupe : s'il est ouvert depuis une autre société du groupe, c'est lui que le lien rouvre.
  if (espace) {
    const { error } = await supabase.from('espaces').update({ jeton: empreinte, jeton_jusqua: jusqua, invite_le: new Date().toISOString() }).eq('client_id', espace.client_id)
    if (error) return { erreur: 'Le lien n’a pas pu être créé. Réessaie.' }
  } else {
    const email = client.email.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erreur: 'Ce client n’a pas d’adresse e-mail valable. Ajoute-la dans sa fiche, puis réessaie.' }
    // Le compte porte la marque « client » : il n'entre que dans son espace, et ne lit aucune table.
    const admin = adminClient()
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { rubis: 'client' } })
    if (error || !data.user)
      return {
        erreur: /already|registered|exists/i.test(error?.message ?? '')
          ? 'Cette adresse e-mail a déjà un compte. Donne une autre adresse à ce client dans sa fiche.'
          : 'Le compte du client n’a pas pu être créé. Vérifie la clé secrète dans les variables de l’hébergement, puis réessaie.',
      }
    const { error: lien } = await supabase.from('espaces').insert({ client_id: client.id, user_id: data.user.id, email, jeton: empreinte, jeton_jusqua: jusqua })
    if (lien) {
      await admin.auth.admin.deleteUser(data.user.id)
      return { erreur: 'L’espace du client n’a pas pu être créé. Réessaie.' }
    }
  }
  // L'adresse du site vient du navigateur (en-tête « origin ») ; à défaut, de l'hôte demandé.
  const entetes = await headers()
  const hote = entetes.get('x-forwarded-host') ?? entetes.get('host')
  const origine = entetes.get('origin') ?? (hote ? `https://${hote}` : '')
  revalidatePath('/clients', 'layout')
  // Son dossier Drive : créé s'il manque, et partagé avec l'email de son espace.
  after(() => dossierAuDepart(moi, client.id))
  const lien = `${origine}/invitation/${jeton}`
  if (!emailPret()) return { lien }
  // L'invitation part par e-mail, depuis Rubis, au nom de mon agence ; le client répond à mon adresse.
  const [profil, ouvert] = await Promise.all([lireProfil(), lireEspace(client.id)])
  const a = ouvert?.email ?? client.email.trim().toLowerCase()
  const m = emailInvitation(lien, profil.nom, client.nom)
  const echec = await envoyerEmail({ a, sujet: m.sujet, texte: m.texte, html: m.html, nom: profil.nom || undefined, repondreA: profil.email || undefined })
  return echec ? { lien, echec } : { lien, envoye: a }
}

// Retire l'accès d'un client à son espace : son compte est supprimé. Ses campagnes, devis et factures restent chez moi.
export async function retirerAcces(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const clientId = String(formData.get('id') ?? '')
  if (!moi || !estIdentifiant(clientId) || !adminPret()) return
  // La lecture passe par mes règles : je ne trouve que l'espace d'un de mes clients (celui de son groupe s'il y en a un).
  const espace = await lireEspace(clientId)
  if (!espace) return
  const { data } = await supabase.from('espaces').select('user_id').eq('client_id', espace.client_id).maybeSingle()
  if (!data) return
  const admin = adminClient()
  // Une agence : les comptes de ses project managers partent avec son espace (27/12/2026). Rien tant que la base n'a pas l'équipe.
  const { data: membres } = await supabase.from('espace_membres').select('user_id').eq('agence_id', espace.client_id)
  for (const m of (membres ?? []) as { user_id: string }[]) await admin.auth.admin.deleteUser(m.user_id)
  await admin.auth.admin.deleteUser((data as { user_id: string }).user_id)
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${clientId}?onglet=espace`)
}

// Plateformes demandées : le client ne voit que celles-ci dans le partage des accès.
export async function reglerPlateformes(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const clientId = String(formData.get('id') ?? '')
  if (!moi || !estIdentifiant(clientId)) return
  const choisies = formData.getAll('plateforme').map(String)
  await supabase.from('clients').update({ plateformes: PLATEFORMES.filter((p) => choisies.includes(p)) }).eq('id', clientId)
  revalidatePath('/clients', 'layout')
}

// « Accès reçu » pour une plateforme (ou retour en arrière), et « Tracking OK » (ou retour en arrière).
export async function confirmerAcces(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const clientId = String(formData.get('id') ?? '')
  if (!moi || !estIdentifiant(clientId)) return
  const action = String(formData.get('action') ?? '')
  if (action === 'tracking' || action === 'tracking-annuler') {
    await supabase.from('clients').update({ tracking_ok_le: action === 'tracking' ? aujourdhui() : null }).eq('id', clientId)
  } else {
    const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
    if (!plateforme) return
    await supabase.from('acces_plateformes').upsert({ client_id: clientId, plateforme, recu_le: action === 'recu' ? aujourdhui() : null }, { onConflict: 'client_id,plateforme' })
    if (action === 'recu') await notifier(supabase, clientId, { titre: 'Accès reçu', detail: `Votre agence a bien reçu l’accès ${plateforme}.`, lien: `/espace/clients/${clientId}` })
  }
  revalidatePath('/clients', 'layout')
}

// Mes identifiants de partenaire et les étapes de partage, plateforme par plateforme.
export async function enregistrerPartenaires(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const partenaires: Record<string, { id: string; etapes: string }> = {}
  PLATEFORMES.forEach((p, i) => {
    partenaires[p] = {
      id: texte(formData.get(`id-${i}`), 120),
      // Les étapes gardent leurs retours à la ligne : une étape par ligne.
      etapes: String(formData.get(`etapes-${i}`) ?? '')
        .split(/\r?\n/)
        .map((l) => l.trim().slice(0, 300))
        .filter(Boolean)
        .slice(0, 8)
        .join('\n'),
    }
  })
  const { error } = await supabase.from('profil').upsert({ user_id: moi, partenaires }, { onConflict: 'user_id' })
  if (error) return { erreur: 'Tes réglages n’ont pas pu être enregistrés. Réessaie.', valeurs }
  const { data: profil } = await supabase.from('profil').select('nom,telephone,email,partenaires').maybeSingle()
  if (profil) await majAgence(supabase, agenceDe(profil as AgenceLien))
  revalidatePath('/mes-informations', 'layout')
  return { ok: 'Réglages enregistrés.' }
}
