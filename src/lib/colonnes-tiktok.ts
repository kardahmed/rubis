import { COLONNES, type Catalogue, type Colonne, type Prereglage } from './colonnes'

// Media buying, onglet TikTok, « Colonnes » (lot E, maquette validée le 25/12/2026) : les colonnes que TikTok donne, rangées
// dans les familles de Meta. TikTok n'a ni Clics (tous), ni Vues de 3 secondes, ni ThruPlays, ni Vidéo vue à 95 %, ni
// Réactions ; il a ses vues de 2 et de 6 secondes, ses J'aime, ses abonnés gagnés, ses visites du profil et ses conversions.
// Ce fichier ne lit rien : il sert au serveur comme au navigateur.

// Une colonne qui porte le même nom chez Meta reste la même (même clé, même nom).
const meta = (cle: string): Colonne => {
  const c = COLONNES.find((x) => x.cle === cle)
  if (!c) throw new Error(`Colonne inconnue : ${cle}`)
  return { cle: c.cle, nom: c.nom, famille: c.famille, droite: c.droite, ...(c.niveaux ? { niveaux: c.niveaux } : {}) }
}

export const COLONNES_TIKTOK: Colonne[] = [
  meta('resultats'),
  meta('cout_resultat'),
  meta('depense'),
  meta('budget'),
  meta('objectif_calcule'),
  meta('ecart'),
  { cle: 'conversions', nom: 'Conversions', famille: 'resultats', droite: true },
  { cle: 'cout_conversion', nom: 'Coût par conversion', famille: 'resultats', droite: true },
  meta('diffusion'),
  meta('impressions'),
  meta('cpm'),
  meta('couverture'),
  meta('repetition'),
  meta('cout_1000_personnes'),
  meta('debut'),
  meta('fin'),
  meta('clics_lien'),
  meta('ctr_lien'),
  meta('cpc_lien'),
  meta('lectures'),
  { cle: 'vues_2s', nom: 'Vues de 2 secondes', famille: 'video', droite: true },
  { cle: 'vues_6s', nom: 'Vues de 6 secondes', famille: 'video', droite: true },
  { cle: 'cout_vue_6s', nom: 'Coût par vue de 6 secondes', famille: 'video', droite: true },
  meta('p25'),
  meta('p50'),
  meta('p75'),
  meta('p100'),
  { cle: 'jaime', nom: 'J’aime', famille: 'interactions', droite: true },
  meta('commentaires'),
  meta('partages'),
  { cle: 'abonnes', nom: 'Abonnés gagnés', famille: 'interactions', droite: true },
  { cle: 'visites_profil', nom: 'Visites du profil', famille: 'interactions', droite: true },
  meta('client'),
  meta('bc'),
  meta('objectif'),
  meta('compte'),
]

// Les préréglages de TikTok. « Performance » : les colonnes d'avant le lot E, dans le même ordre.
export const PREREGLAGES_TIKTOK: Prereglage[] = [
  { cle: 'performance', nom: 'Performance', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'budget', 'depense', 'impressions', 'cpm', 'couverture', 'repetition', 'ctr_lien', 'clics_lien'] },
  { cle: 'performance_clics', nom: 'Performance et clics', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'budget', 'depense', 'impressions', 'cpm', 'couverture', 'repetition', 'clics_lien', 'cpc_lien', 'ctr_lien', 'fin'] },
  { cle: 'interactions', nom: 'Interactions', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'depense', 'impressions', 'jaime', 'commentaires', 'partages', 'abonnes', 'visites_profil', 'clics_lien', 'ctr_lien'] },
  { cle: 'video', nom: 'Vidéo', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'depense', 'impressions', 'lectures', 'vues_2s', 'vues_6s', 'cout_vue_6s', 'p25', 'p50', 'p75', 'p100'] },
]

// Ce qu'une formule de TikTok peut utiliser : des nombres qui s'additionnent d'une ligne à l'autre.
export const MESURES_TIKTOK: [string, string, boolean][] = [
  ['depense', 'Montant dépensé', false],
  ['impressions', 'Impressions', false],
  ['couverture', 'Couverture', false],
  ['resultats', 'Résultats', false],
  ['clics_lien', 'Clics sur le lien', false],
  ['conversions', 'Conversions', false],
  ['lectures', 'Lectures de la vidéo', false],
  ['vues_2s', 'Vues de 2 secondes', false],
  ['vues_6s', 'Vues de 6 secondes', false],
  ['p25', 'Vidéo vue à 25 %', false],
  ['p50', 'Vidéo vue à 50 %', false],
  ['p75', 'Vidéo vue à 75 %', false],
  ['p100', 'Vidéo vue à 100 %', false],
  ['jaime', 'J’aime', false],
  ['commentaires', 'Commentaires', false],
  ['partages', 'Partages', false],
  ['abonnes', 'Abonnés gagnés', false],
  ['visites_profil', 'Visites du profil', false],
]

export const CATALOGUE_TIKTOK: Catalogue = { colonnes: COLONNES_TIKTOK, prereglages: PREREGLAGES_TIKTOK, mesures: MESURES_TIKTOK }
