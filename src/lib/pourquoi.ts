// Media buying, « Pourquoi le coût a bougé » (ligne 5, maquettes validées le 15/12/2026).
// Le coût par résultat se décompose en trois causes : l'enchère (CPM), le créatif (CTR) et l'après-clic (résultats ÷ clics).
// coût = CPM ÷ 1000 ÷ (CTR × taux après le clic) : la hausse du coût est donc la somme exacte de trois parts.
// Ce fichier ne lit rien : il calcule.

export type Sommes = { depense: number; impressions: number; clics: number; clics_lien: number; resultats: number }
export type CleCause = 'apres_clic' | 'enchere' | 'creatif'
export type Cause = { cle: CleCause; avant: number; apres: number; pct: number; part: number }
export type Decomposition = {
  cout: { avant: number; apres: number; pct: number }
  // Les clics qui servent au CTR et à l'après-clic : ceux du lien quand il y en a, sinon tous les clics.
  clics: 'lien' | 'tous' | null
  // Vide quand le coût ne se décompose pas (pas de clics, ou un résultat qui se compte à l'affichage).
  causes: Cause[]
  // Le coût n'a presque pas bougé (moins de 3 %) : rien à expliquer.
  stable: boolean
}

const pct = (avant: number, apres: number) => Math.round(((apres - avant) / avant) * 100)
// Un résultat compté à l'affichage (personnes touchées, impressions) ne passe pas par un clic.
export const resultatAffichage = (type: string) => /(^|:)(reach|impressions)$/.test(type)

export function decomposer(avant: Sommes, apres: Sommes, type: string): Decomposition | null {
  if (!(avant.resultats > 0 && apres.resultats > 0 && avant.depense > 0 && apres.depense > 0)) return null
  const coutAvant = avant.depense / avant.resultats
  const coutApres = apres.depense / apres.resultats
  const cout = { avant: coutAvant, apres: coutApres, pct: pct(coutAvant, coutApres) }
  const stable = Math.abs(cout.pct) < 3
  const clics = avant.clics_lien > 0 && apres.clics_lien > 0 ? 'lien' : avant.clics > 0 && apres.clics > 0 ? 'tous' : null
  if (!clics || resultatAffichage(type) || !(avant.impressions > 0 && apres.impressions > 0)) return { cout, clics: null, causes: [], stable }
  const n = (s: Sommes) => (clics === 'lien' ? s.clics_lien : s.clics)
  const cpm = (s: Sommes) => (s.depense / s.impressions) * 1000
  const ctr = (s: Sommes) => n(s) / s.impressions
  const taux = (s: Sommes) => s.resultats / n(s)
  const total = Math.log(coutApres / coutAvant)
  // Un CTR ou un taux qui monte fait baisser le coût : leur part est de signe contraire.
  const brutes: [CleCause, number, number, number][] = [
    ['enchere', cpm(avant), cpm(apres), Math.log(cpm(apres) / cpm(avant))],
    ['creatif', ctr(avant), ctr(apres), -Math.log(ctr(apres) / ctr(avant))],
    ['apres_clic', taux(avant), taux(apres), -Math.log(taux(apres) / taux(avant))],
  ]
  const causes = brutes
    .map(([cle, a, b, effet]): Cause => ({ cle, avant: a, apres: b, pct: pct(a, b), part: Math.abs(total) < 1e-9 ? 0 : Math.round((effet / total) * 100) }))
    .sort((x, y) => Math.abs(y.part) - Math.abs(x.part))
  return { cout, clics, causes, stable }
}

const NOMS: Record<CleCause, string> = { apres_clic: 'Après le clic', enchere: 'Enchère', creatif: 'Créatif' }
export const nomCause = (c: CleCause) => NOMS[c]

// La phrase d'une cause : ce qui s'est passé, en mots de tous les jours.
export function phraseCause(c: Cause, resultats: string): string {
  const presque = Math.abs(c.pct) < 3
  const peu = Math.abs(c.pct) < 10
  if (c.cle === 'enchere') return presque ? 'Meta te vend l’affichage presque au même prix.' : c.pct > 0 ? `Meta te vend l’affichage ${peu ? 'un peu ' : ''}plus cher.` : `Meta te vend l’affichage ${peu ? 'un peu ' : ''}moins cher.`
  if (c.cle === 'creatif') return presque ? 'La pub accroche presque autant.' : c.pct > 0 ? `La pub accroche ${peu ? 'un peu ' : ''}plus.` : `La pub accroche ${peu ? 'un peu ' : ''}moins.`
  return presque ? `Presque autant de clics deviennent des ${resultats}.` : c.pct > 0 ? `Plus de clics deviennent des ${resultats}.` : `Moins de clics deviennent des ${resultats}.`
}

// Ce qu'il faut regarder : la cause qui pèse le plus, et un mot sur les deux autres quand elles n'ont presque pas bougé.
export function verdict(d: Decomposition): { ton: 'alerte' | 'ok' | 'neutre'; texte: string } {
  if (d.stable) return { ton: 'neutre', texte: 'Le coût n’a presque pas bougé d’une période à l’autre.' }
  const hausse = d.cout.pct > 0
  const ton = hausse ? 'alerte' : 'ok'
  if (d.causes.length === 0) return { ton, texte: hausse ? 'Le coût monte. Sans clics à compter, Rubis ne peut pas le découper : il suit l’enchère (le CPM) et la répétition.' : 'Le coût baisse. Sans clics à compter, Rubis ne peut pas le découper : il suit l’enchère (le CPM) et la répétition.' }
  const [premiere, ...autres] = d.causes
  // La première cause va dans le sens du coût : c'est elle qui l'explique.
  const calmes = autres.every((c) => Math.abs(c.pct) < 6)
  const reste = calmes ? (premiere.cle === 'apres_clic' ? ' L’enchère et l’accroche n’ont presque pas bougé' : premiere.cle === 'enchere' ? ' L’accroche et l’après-clic n’ont presque pas bougé' : ' L’enchère et l’après-clic n’ont presque pas bougé') : ''
  if (hausse) {
    const quoi: Record<CleCause, [string, string]> = {
      apres_clic: ['Le problème est après le clic.', 'regarde la page, le formulaire ou l’offre.'],
      enchere: ['Le problème est l’enchère : l’affichage coûte plus cher.', 'regarde l’audience (trop étroite, déjà saturée) et la concurrence de ces jours-là.'],
      creatif: ['Le problème est le créatif : la pub accroche moins.', 'regarde la répétition et prépare de nouveaux créatifs.'],
    }
    const [titre, faire] = quoi[premiere.cle]
    return { ton, texte: `${titre}${reste ? `${reste} : ${faire}` : ` ${faire.charAt(0).toUpperCase()}${faire.slice(1)}`}` }
  }
  const mieux: Record<CleCause, string> = {
    apres_clic: 'Le coût baisse grâce à l’après-clic : plus de clics vont jusqu’au résultat.',
    enchere: 'Le coût baisse grâce à l’enchère : Meta te vend l’affichage moins cher.',
    creatif: 'Le coût baisse grâce au créatif : la pub accroche plus.',
  }
  return { ton, texte: `${mieux[premiere.cle]}${reste ? `${reste}.` : ''}` }
}

// La part d'une cause, dite : « 76 % de la hausse », ou « freine la hausse » quand elle va dans l'autre sens.
export function direPart(c: Cause, hausse: boolean): string {
  const sens = hausse ? 'hausse' : 'baisse'
  return c.part >= 0 ? `de la ${sens}` : `à contre-sens : freine la ${sens}`
}
