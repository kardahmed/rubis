'use server'

import { creneaux, ELEMENTS, ETAPES, fini, lienPartage, lireNumero, lirePage, nomElement, quandCourt, type Blocage, type Element, type Lien } from '@/lib/acces-clients'
import { aujourdhui } from '@/lib/calculs'
import { demanderChezMeta, majPlateformes, noterAcces, ouvrirAcces, suivrePartage, verifierClient, type AccesOuvert } from '@/lib/donnees-acces'
import { emailBlocage, envoyerEmail } from '@/lib/email'
import { CASIER, TAILLE_MAX, formatFichier } from '@/lib/fichiers'
import { origineSite } from '@/lib/donnees-drive'
import { adminClient } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

// Le parcours du client, par son lien, sans compte (maquette validée le 01/01/2027). Chaque geste repasse par le jeton :
// il n'écrit que dans les accès de ce client, et rien de ce qui revient ne parle d'un autre.

const PLUS_ACTIF = 'Ce lien n’est plus actif. Demandez-en un nouveau à votre agence.'
const ECHEC = 'Ça n’a pas marché. Réessayez.'

// Ce que la page du client a le droit de savoir d'un accès.
export type Vu = Pick<Element, 'plateforme' | 'element' | 'nom' | 'compte' | 'fait_le' | 'recu_le' | 'sans'>
const vus = (l: Element[]): Vu[] => l.map(({ plateforme, element, nom, compte, fait_le, recu_le, sans }) => ({ plateforme, element, nom: element === 'page' ? nom : '', compte, fait_le, recu_le, sans }))

const maintenant = () => new Date().toISOString()
// Moi qui ouvre le lien pour le voir : rien ne se note, ce n'est pas le client.
const moiMeme = async (o: AccesOuvert) => (await utilisateur()).id === o.client.user_id
const ecrire = (o: AccesOuvert, champs: Partial<Lien> & { demandes?: number }) => adminClient().from('acces_liens').update(champs).eq('client_id', o.lien.client_id)

// Le client avance : son étape et l'heure. Revenir dans le parcours lève un blocage, sauf un appel déjà fixé.
export async function avancer(d: { jeton: string; etape: string; bm?: 'oui' | 'non' }): Promise<void> {
  const o = await ouvrirAcces(d?.jeton)
  if (!o || !Object.hasOwn(ETAPES, d.etape) || (await moiMeme(o))) return
  const premier = !o.lien.ouvert_le
  await ecrire(o, {
    etape: d.etape,
    vu_le: maintenant(),
    ...(premier ? { ouvert_le: maintenant() } : {}),
    ...(d.bm === 'oui' || d.bm === 'non' ? { bm: d.bm } : {}),
    ...(o.lien.blocage && o.lien.blocage !== 'appel' && d.etape !== o.lien.etape ? { blocage: '' as const, blocage_detail: '' } : {}),
  })
  if (premier) await noterAcces(adminClient(), o.lien.client_id, 'Ouvre le lien')
  if (d.etape !== 'accueil' && d.etape !== o.lien.etape) await noterAcces(adminClient(), o.lien.client_id, ETAPES[d.etape])
}

export type Retour = { erreur: string } | { elements: Vu[]; envoyees?: string[]; bmNom?: string }

// Sa page et son compte pub : notés, puis demandés à Meta. « envoyees » : ce qu'il verra dans ses demandes ; le reste, il le
// partage lui-même avec le numéro de l'agence.
export async function donnerComptes(d: { jeton: string; page: string; compte: string }): Promise<Retour> {
  const o = await ouvrirAcces(d?.jeton)
  if (!o) return { erreur: PLUS_ACTIF }
  const attend = (n: string) => o.elements.some((e) => e.plateforme === 'Meta' && e.element === n && !fini(e))
  const besoinPage = attend('page') || attend('instagram')
  let saisiePage = String(d.page ?? '').trim().slice(0, 300)
  const partage = besoinPage ? lienPartage(saisiePage) : null
  if (partage) saisiePage = (await suivrePartage(partage)) ?? ''
  const lue = lirePage(saisiePage)
  const numero = lireNumero(String(d.compte ?? ''))
  if (besoinPage && !lue) return { erreur: partage ? 'Facebook ne dit pas quelle page c’est. Écrivez plutôt son adresse, par exemple facebook.com/votrepage.' : 'Collez le lien de votre page Facebook, par exemple facebook.com/votrepage.' }
  if (attend('compte') && !numero) return { erreur: 'Le numéro du compte pub ne contient que des chiffres.' }
  if (await moiMeme(o)) return { erreur: 'Tu regardes ce lien avec ton compte Rubis : la demande n’est pas envoyée.' }
  const db = adminClient()
  const jour = aujourdhui()
  const cle = lue?.id ?? lue?.nom ?? ''
  const garder = async (element: string, compte: string, nom: string, fait: boolean) => {
    await db
      .from('acces_elements')
      .update({ compte: compte.slice(0, 120), ...(nom ? { nom: nom.slice(0, 200) } : {}), ...(fait ? { fait_le: jour } : {}) })
      .match({ client_id: o.lien.client_id, plateforme: 'Meta', element })
      .is('recu_le', null)
  }
  if (besoinPage && cle) {
    await garder('page', cle, '', false)
    await garder('instagram', cle, '', false)
  }
  if (attend('compte')) await garder('compte', numero, '', false)
  // Ce que l'agence voit déjà est reçu tout de suite : rien à demander à Meta, ni au client (01/01/2027).
  await verifierClient(o.lien.client_id).catch(() => 0)
  const o2 = (await ouvrirAcces(d.jeton)) ?? o
  const manque = o2.elements.some((e) => e.plateforme === 'Meta' && ['page', 'compte'].includes(e.element) && !fini(e))
  // Un plafond de demandes par lien : un lien qui circule ne peut pas en envoyer sans fin.
  const envoi = manque && o.lien.demandes < 10 ? await demanderChezMeta(o2, { page: saisiePage, compte: numero }) : { page: null, envoyees: [] as string[], bm_nom: '' }
  if (envoi.page) for (const e of ['page', 'instagram']) await garder(e, envoi.page.id, e === 'page' ? envoi.page.nom : '', false)
  for (const e of envoi.envoyees) await garder(e, e === 'page' ? (envoi.page?.id ?? cle) : numero, '', true)
  const envoyees = [...new Set([...(o.lien.infos.envoyees ?? []), ...envoi.envoyees])]
  await ecrire(o, { infos: { ...o2.lien.infos, envoyees, ...(envoi.bm_nom ? { bm_nom: envoi.bm_nom } : {}) }, demandes: o.lien.demandes + 1, vu_le: maintenant() })
  await noterAcces(db, o.lien.client_id, envoi.envoyees.length ? `Demande envoyée chez Meta : ${envoi.envoyees.map((x) => nomElement('Meta', x)).join(', ')}` : 'Donne sa page et son compte pub')
  const apres = await ouvrirAcces(d.jeton)
  return { elements: vus(apres?.elements ?? o.elements), envoyees, bmNom: envoi.bm_nom }
}

// « C'est fait, vérifier » : ce qu'il dit avoir partagé est noté, puis Rubis regarde.
export async function verifierPartage(d: { jeton: string; plateforme: string; elements: string[]; compte?: string }): Promise<Retour> {
  const o = await ouvrirAcces(d?.jeton)
  if (!o) return { erreur: PLUS_ACTIF }
  if (!ELEMENTS[d.plateforme]) return { erreur: ECHEC }
  if (await moiMeme(o)) return { elements: vus(o.elements) }
  const db = adminClient()
  const dits = o.elements.filter((e) => e.plateforme === d.plateforme && !fini(e) && (Array.isArray(d.elements) ? d.elements : []).includes(e.element))
  const numero = typeof d.compte === 'string' ? lireNumero(d.compte) : ''
  if (d.compte && !numero) return { erreur: 'Le numéro ne contient que des chiffres.' }
  for (const e of dits)
    await db
      .from('acces_elements')
      .update({ fait_le: aujourdhui(), ...(numero && e.element === 'compte' ? { compte: numero } : {}) })
      .match({ client_id: o.lien.client_id, plateforme: e.plateforme, element: e.element })
  if (dits.length) await noterAcces(db, o.lien.client_id, `« C’est fait » : ${dits.map((e) => nomElement(e.plateforme, e.element)).join(', ')} (${d.plateforme})`)
  await ecrire(o, { vu_le: maintenant() })
  // Pas plus d'une vérification toutes les quinze secondes pour un même lien.
  if (!o.lien.verifie_le || Date.now() - Date.parse(o.lien.verifie_le) > 15_000) await verifierClient(o.lien.client_id).catch(() => 0)
  await majPlateformes(db, o.lien.client_id)
  const apres = await ouvrirAcces(d.jeton)
  return { elements: vus(apres?.elements ?? o.elements) }
}

// « Je n'ai pas de pixel ».
export async function sansPixel(d: { jeton: string; plateforme: string }): Promise<Retour> {
  const o = await ouvrirAcces(d?.jeton)
  if (!o) return { erreur: PLUS_ACTIF }
  if (await moiMeme(o)) return { elements: vus(o.elements) }
  const db = adminClient()
  if (o.elements.some((e) => e.plateforme === d.plateforme && e.element === 'pixel' && !fini(e))) {
    await db.from('acces_elements').update({ sans: true }).match({ client_id: o.lien.client_id, plateforme: d.plateforme, element: 'pixel' })
    await noterAcces(db, o.lien.client_id, `N’a pas de pixel ${d.plateforme}`)
    await majPlateformes(db, o.lien.client_id)
  }
  const apres = await ouvrirAcces(d.jeton)
  return { elements: vus(apres?.elements ?? o.elements) }
}

// Je suis prévenu par e-mail, à mon adresse : un blocage, un appel.
async function prevenir(o: AccesOuvert, quoi: string, detail: string) {
  if (!o.agence.email) return
  const m = emailBlocage(`${await origineSite()}/clients/${o.client.id}?onglet=acces`, o.client.nom, quoi, detail)
  await envoyerEmail({ a: o.agence.email, sujet: m.sujet, texte: m.texte, html: m.html }).catch(() => null)
}

async function bloquer(o: AccesOuvert, blocage: Exclude<Blocage, ''>, detail: string, champs: Partial<Lien> = {}) {
  await ecrire(o, { blocage, blocage_detail: detail.slice(0, 500), vu_le: maintenant(), ...champs })
}

// « Je ne suis pas administrateur » : il envoie lui-même le lien à la bonne personne ; je vois à qui.
export async function direAdmin(d: { jeton: string; qui: string; telephone: string }): Promise<{ erreur?: string }> {
  const o = await ouvrirAcces(d?.jeton)
  if (!o) return { erreur: PLUS_ACTIF }
  if (await moiMeme(o)) return {}
  const qui = ['Un associé ou un employé', 'Une ancienne agence', 'Je ne sais pas'].find((x) => x === d.qui) ?? 'Je ne sais pas'
  const telephone = String(d.telephone ?? '').replace(/[^\d+ ]/g, '').slice(0, 30)
  const detail = qui === 'Je ne sais pas' ? 'Ne sait pas qui gère sa page' : `${qui}${telephone ? `, ${telephone}` : ''}`
  await bloquer(o, 'admin', detail)
  await noterAcces(adminClient(), o.lien.client_id, `N’est pas administrateur. ${detail}`)
  if (o.lien.blocage !== 'admin') await prevenir(o, 'N’est pas administrateur de sa page', detail)
  return {}
}

// « Meta affiche une erreur » : sa capture, rangée dans mon casier privé.
export async function envoyerCapture(formData: FormData): Promise<{ erreur?: string }> {
  const o = await ouvrirAcces(formData.get('jeton'))
  if (!o) return { erreur: PLUS_ACTIF }
  if (await moiMeme(o)) return {}
  const f = formData.get('capture')
  if (!(f instanceof File) || !f.size) return { erreur: 'Choisissez une image.' }
  if (f.size > TAILLE_MAX) return { erreur: 'Cette image dépasse 4 Mo. Choisissez-en une plus légère.' }
  const octets = new Uint8Array(await f.arrayBuffer())
  const format = formatFichier(octets)
  if (!format || format.type === 'application/pdf') return { erreur: 'Choisissez une image JPEG, PNG ou WebP.' }
  const db = adminClient()
  const chemin = `${o.client.user_id}/acces/${crypto.randomUUID()}.${format.extension}`
  const { error } = await db.storage.from(CASIER).upload(chemin, octets, { contentType: format.type, upsert: false })
  if (error) return { erreur: 'L’image n’est pas partie. Réessayez.' }
  // La nouvelle capture remplace l'ancienne.
  if (o.lien.capture) await db.storage.from(CASIER).remove([o.lien.capture])
  await bloquer(o, 'erreur', ETAPES[o.lien.etape] ?? '', { capture: chemin })
  await noterAcces(db, o.lien.client_id, 'Meta affiche une erreur, capture envoyée')
  if (o.lien.blocage !== 'erreur') await prevenir(o, 'Meta affiche une erreur', 'Sa capture est dans sa fiche.')
  return {}
}

// « Je veux le faire avec vous » : un des horaires proposés.
export async function fixerAppel(d: { jeton: string; le: string }): Promise<{ erreur?: string }> {
  const o = await ouvrirAcces(d?.jeton)
  if (!o) return { erreur: PLUS_ACTIF }
  const c = creneaux(Date.now()).find((x) => x.le === d.le)
  if (!c) return { erreur: 'Cet horaire n’est plus proposé. Choisissez-en un autre.' }
  if (await moiMeme(o)) return {}
  await bloquer(o, 'appel', '', { appel_le: c.le })
  await noterAcces(adminClient(), o.lien.client_id, `Demande un appel le ${quandCourt(c.le)}`)
  if (o.lien.appel_le === null || Date.parse(o.lien.appel_le) !== Date.parse(c.le)) await prevenir(o, `Appel le ${quandCourt(c.le)}`, '15 minutes, pour partager ses accès avec toi.')
  return {}
}

// « Je ne trouve pas la demande » : il partage alors lui-même, avec le numéro de l'agence.
export async function direIntrouvable(d: { jeton: string }): Promise<void> {
  const o = await ouvrirAcces(d?.jeton)
  if (!o || (await moiMeme(o))) return
  await ecrire(o, { infos: { ...o.lien.infos, envoyees: [] }, vu_le: maintenant() })
  await noterAcces(adminClient(), o.lien.client_id, 'Ne trouve pas la demande : il partage lui-même')
}
