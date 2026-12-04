import { PLATEFORMES } from './ads'

// Partage des accès : ce que le client fait, plateforme par plateforme, pour me donner la main sur ses comptes.
// Je règle mon identifiant de partenaire et les étapes dans « Mes informations ». On démarre en manuel :
// le client suit les étapes et dit « C'est fait », puis je confirme « Accès reçu ».

export type Partenaire = { id: string; etapes: string }
export type Partenaires = Record<string, Partenaire>
export type AccesPlateforme = { plateforme: string; fait_le: string | null; recu_le: string | null }

// Ce qui est partagé, en une ligne.
export const CE_QUI_EST_PARTAGE: Record<string, string> = {
  Meta: 'Facebook et Instagram : compte publicitaire, Page, Instagram et pixel.',
  TikTok: 'Compte publicitaire et pixel.',
  'Google Ads': 'Compte Google Ads et suivi des conversions.',
  Snapchat: 'Compte publicitaire et pixel.',
  LinkedIn: 'Compte publicitaire.',
  YouTube: 'Chaîne YouTube, par Google Ads.',
}

// Étapes de départ, une par ligne. « {id} » est remplacé par mon identifiant de partenaire.
export const ETAPES_DEFAUT: Record<string, string> = {
  Meta: [
    'Dans les paramètres de votre Business Manager, ouvrez « Partenaires ».',
    'Ajoutez notre Business Manager comme partenaire, avec cet identifiant : {id}',
    'Partagez votre compte publicitaire, votre Page, votre compte Instagram et votre pixel.',
  ].join('\n'),
  TikTok: ['Dans votre Business Center, ajoutez notre Business Center comme partenaire, avec cet identifiant : {id}', 'Partagez votre compte publicitaire et votre pixel.'].join('\n'),
  'Google Ads': ['Envoyez à votre agence l’identifiant de votre compte Google Ads.', 'Acceptez l’invitation de notre compte administrateur : {id}'].join('\n'),
  Snapchat: ['Dans votre Business Manager, donnez l’accès à notre organisation, avec cet identifiant : {id}', 'Partagez votre compte publicitaire et votre pixel.'].join('\n'),
  LinkedIn: ['Dans votre Campaign Manager, donnez l’accès à votre compte publicitaire, avec cet identifiant : {id}'].join('\n'),
  YouTube: ['Les campagnes YouTube passent par Google Ads : partagez votre compte Google Ads.', 'Reliez votre chaîne YouTube à ce compte Google Ads.'].join('\n'),
}

// Mon réglage pour une plateforme : ce que j'ai enregistré, sinon le texte de départ.
export const partenaireDe = (partenaires: Partenaires | null | undefined, plateforme: string): Partenaire => ({
  id: partenaires?.[plateforme]?.id ?? '',
  etapes: partenaires?.[plateforme]?.etapes?.trim() ? partenaires[plateforme].etapes : (ETAPES_DEFAUT[plateforme] ?? ''),
})

// Les étapes d'une plateforme, prêtes à afficher : une par ligne, avec la place de l'identifiant.
// Chaque étape est coupée autour de « {id} » pour montrer l'identifiant dans un champ à copier.
export const etapesDe = (p: Partenaire) =>
  p.etapes
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => ({ avant: l.split('{id}')[0].trim(), identifiant: l.includes('{id}'), apres: (l.split('{id}')[1] ?? '').trim() }))

// Où en est le partage d'une plateforme : à faire, fait par le client (j'ai à confirmer), ou reçu.
export const etatAcces = (a: AccesPlateforme | undefined) => (a?.recu_le ? 'recu' : a?.fait_le ? 'attente' : 'afaire')

// Les plateformes demandées, dans l'ordre habituel.
export const plateformesDemandees = (demandees: string[]) => PLATEFORMES.filter((p) => demandees.includes(p))
