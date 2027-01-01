// Accès des clients (maquette validée le 01/01/2027) : ce qui se demande, où en est chaque accès, et le parcours du client.
// Rien ici ne lit la base : ces règles servent autant à ma page Clients qu'au lien ouvert sur le téléphone du client.

export type NomElement = 'page' | 'instagram' | 'compte' | 'pixel' | 'chaine'

// Ce qui se partage, plateforme par plateforme.
export const ELEMENTS: Record<string, [NomElement, string][]> = {
  Meta: [
    ['page', 'Page Facebook'],
    ['instagram', 'Instagram'],
    ['compte', 'Compte pub'],
    ['pixel', 'Pixel'],
  ],
  TikTok: [
    ['compte', 'Compte pub'],
    ['pixel', 'Pixel'],
  ],
  'Google Ads': [['compte', 'Compte Google Ads']],
  Snapchat: [
    ['compte', 'Compte pub'],
    ['pixel', 'Pixel'],
  ],
  LinkedIn: [['compte', 'Compte pub']],
  YouTube: [['chaine', 'Chaîne YouTube']],
}
export const nomElement = (plateforme: string, element: string) => ELEMENTS[plateforme]?.find(([e]) => e === element)?.[1] ?? element

export type Element = {
  plateforme: string
  element: NomElement
  compte: string
  nom: string
  demande_le: string | null
  fait_le: string | null
  recu_le: string | null
  sans: boolean
  auto: boolean
}

// « sans » : le client n'en a pas (pas de pixel). « attente » : il dit que c'est fait, ou la demande est partie chez Meta.
export type EtatElement = 'recu' | 'sans' | 'attente' | 'afaire'
export const etatElement = (e: Pick<Element, 'recu_le' | 'sans' | 'fait_le'>): EtatElement => (e.recu_le ? 'recu' : e.sans ? 'sans' : e.fait_le ? 'attente' : 'afaire')
export const fini = (e: Pick<Element, 'recu_le' | 'sans' | 'fait_le'>) => Boolean(e.recu_le || e.sans)

// Toujours dans le même ordre : celui de la liste ci-dessus.
const RANG = Object.entries(ELEMENTS).flatMap(([p, l]) => l.map(([e]) => `${p}/${e}`))
export const ranger = <T extends { plateforme: string; element: string }>(l: T[]) => [...l].sort((a, b) => RANG.indexOf(`${a.plateforme}/${a.element}`) - RANG.indexOf(`${b.plateforme}/${b.element}`))

// Les étapes du client, et ce que j'en lis de mon côté. Une plateforme autre que Meta a une seule étape.
export const ETAPES: Record<string, string> = {
  accueil: 'A ouvert le lien',
  bm: 'Le Business Manager',
  bm_voir: 'Cherche son Business Manager',
  bm_creer: 'Crée son Business Manager',
  comptes: 'Sa page et son compte pub',
  compte_creer: 'Crée son compte pub',
  demandes: 'Les demandes à accepter',
  partage: 'Le partage chez Meta',
  bilan: 'La vérification de Meta',
  tiktok: 'TikTok',
  google_ads: 'Google Ads',
  snapchat: 'Snapchat',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  fin: 'La fin',
}
export const etapeDe = (plateforme: string) => plateforme.toLowerCase().replace(/\s+/g, '_')

export type Blocage = '' | 'demande' | 'admin' | 'erreur' | 'appel'
export const BLOCAGES: Record<Exclude<Blocage, ''>, string> = {
  demande: 'Ne trouve pas la demande',
  admin: 'N’est pas administrateur',
  erreur: 'Meta affiche une erreur',
  appel: 'Veut le faire avec toi',
}

export type Lien = {
  client_id: string
  jeton: string
  message: string
  etape: string
  bm: '' | 'oui' | 'non'
  infos: InfosLien
  blocage: Blocage
  blocage_detail: string
  capture: string
  appel_le: string | null
  cree_le: string
  envoye_le: string | null
  relance_le: string | null
  ouvert_le: string | null
  vu_le: string | null
  verifie_le: string | null
}
// envoyees : les demandes parties chez Meta. pixel_vu : le dernier événement que Meta a reçu de son pixel.
// nom : le nom du groupe, quand le client a plusieurs sociétés (01/01/2027).
// bm_nom : le nom de mon Business Manager, tel que Meta l'affiche dans ses demandes.
export type InfosLien = { envoyees?: string[]; pixel_vu?: string; bm_nom?: string; agence?: AgenceLien; nom?: string }
// Mes coordonnées, gardées avec le lien : la page du client n'a pas accès à mon profil.
export type AgenceLien = { nom: string; telephone: string; email: string; partenaires: Record<string, { id: string; etapes: string }> }

export type EtatLien = 'pret' | 'bloque' | 'envoye' | 'encours'
export const etatLien = (l: Pick<Lien, 'blocage' | 'ouvert_le'>, elements: Element[]): EtatLien =>
  elements.length > 0 && elements.every(fini) ? 'pret' : l.blocage ? 'bloque' : l.ouvert_le ? 'encours' : 'envoye'

const JOUR = 86_400_000
// À relancer : rien n'a bougé depuis un jour, et il n'est ni prêt ni bloqué (un client bloqué attend mon aide).
export const aRelancer = (l: Lien, elements: Element[], maintenant: number) => {
  if (['pret', 'bloque'].includes(etatLien(l, elements))) return false
  const dernier = Math.max(...[l.cree_le, l.envoye_le, l.relance_le, l.vu_le].map((x) => (x ? Date.parse(x) : 0)))
  return maintenant - dernier > JOUR
}

// « 02/01 à 10 h » : l'heure d'Alger.
const ALGER = { timeZone: 'Africa/Algiers' } as const
export const quandCourt = (iso: string) => {
  const p = new Intl.DateTimeFormat('fr-FR', { ...ALGER, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
  const de = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return `${de('day')}/${de('month')} à ${de('hour')} h${de('minute') === '00' ? '' : ` ${de('minute')}`}`
}

export const ouIlEnEst = (l: Lien, elements: Element[]) => {
  const etat = etatLien(l, elements)
  if (etat === 'pret') return 'Tout est reçu'
  if (l.blocage === 'appel' && l.appel_le) return `Appel le ${quandCourt(l.appel_le)}`
  if (l.blocage) return BLOCAGES[l.blocage]
  if (etat === 'envoye') return 'Lien pas encore ouvert'
  return ETAPES[l.etape] ?? ETAPES.accueil
}

// Les horaires d'appel proposés : le prochain 18 h, puis 10 h et 15 h. L'Algérie est à UTC+1 toute l'année.
export function creneaux(maintenant: number): { le: string; label: string }[] {
  const alger = new Date(maintenant + 3_600_000)
  const minuit = Date.UTC(alger.getUTCFullYear(), alger.getUTCMonth(), alger.getUTCDate())
  const jourLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const liste: { le: string; label: string }[] = []
  for (let j = 0; j < 4 && liste.length < 3; j++)
    for (const h of j === 0 ? [18] : [10, 15]) {
      const le = minuit + j * JOUR + (h - 1) * 3_600_000
      // Une heure devant soi au moins.
      if (le - maintenant < 3_600_000 || liste.length >= 3) continue
      const jour = j === 0 ? 'Aujourd’hui' : j === 1 ? 'Demain' : jourLong.format(new Date(minuit + j * JOUR)).replace(/^./, (x) => x.toUpperCase())
      liste.push({ le: new Date(le).toISOString(), label: `${jour}, ${h} h` })
    }
  return liste
}

// La page Facebook collée par le client : son adresse (avec ou sans https), son nom court ou son numéro. Rien sinon.
export function lirePage(saisie: string): { id?: string; nom?: string } | null {
  const v = saisie.trim()
  if (/^\d{5,32}$/.test(v)) return { id: v }
  let chemin = v
  const m = v.match(/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.com|fb\.me)\/(.*)$/i)
  if (m) chemin = m[1]
  else if (/[/\s]/.test(v) || v.length < 3) return null
  const id = chemin.match(/[?&]id=(\d{5,32})/)?.[1]
  if (id) return { id }
  const parts = chemin.split(/[?#]/)[0].split('/').filter(Boolean)
  // « /people/Nom/123 », « /pages/Nom/123 », « /p/Nom-123 » : le numéro est au bout.
  if (['people', 'pages', 'p'].includes(parts[0]?.toLowerCase())) {
    const n = parts[parts.length - 1]?.match(/(\d{5,32})$/)?.[1]
    return n ? { id: n } : null
  }
  const nom = (parts[0] ?? '').replace(/^@/, '')
  return /^[\w.-]{3,80}$/.test(nom) && !['profile.php', 'share', 'groups', 'watch', 'reel'].includes(nom.toLowerCase()) ? { nom } : null
}
// Le lien que l'application Facebook copie sur un téléphone (« facebook.com/share/… ») ne dit pas quelle page c'est : Rubis
// le suit pour le savoir.
export const lienPartage = (v: string) => v.trim().match(/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)?facebook\.com\/(share\/[\w/-]{3,80})/i)?.[1] ?? null

// Un numéro de compte : des chiffres (« act_123 », « 123-456-7890 » sont acceptés). TikTok et les autres aussi.
export const lireNumero = (v: string) => {
  const n = v.replace(/^act_/i, '').replace(/[\s.-]/g, '')
  return /^\d{6,32}$/.test(n) ? n : ''
}

export const JETON = /^[A-Za-z0-9_-]{20,64}$/

const prenom = (contact: string) => contact.trim().slice(0, 80)
export const messageAcces = (contact: string) => `Bonjour${prenom(contact) ? ` ${prenom(contact)}` : ''}, pour lancer vos campagnes, il me faut l’accès à vos comptes. Ce lien vous guide étape par étape.`
export const messageRelance = (contact: string, elements: Element[], lien: string) => {
  const reste = ranger(elements.filter((e) => !fini(e)))
  const quoi = reste.map((e) => `${nomElement(e.plateforme, e.element)}${['Google Ads', 'YouTube'].includes(e.plateforme) || ['page', 'instagram'].includes(e.element) ? '' : ` ${e.plateforme}`}`).join(', ')
  return `Bonjour${prenom(contact) ? ` ${prenom(contact)}` : ''}, il reste ${reste.length > 1 ? `${reste.length} accès` : 'un accès'} à partager pour lancer vos campagnes : ${quoi}. Le lien reprend là où vous vous êtes arrêté.\n${lien}`
}
