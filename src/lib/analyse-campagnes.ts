import { daPrecis, indicateursAutorises, type LigneCampagne } from './colonnes-client'
import { nombre } from './format'

// L'onglet « Analyse » des campagnes d'un client (demande d'Ahmad du 21/12/2026, maquette validée le 25/12/2026) : le coût
// total des campagnes affichées, puis chaque mesure qu'elles ont obtenue, toutes ensemble, quel que soit leur objectif et sur
// toutes les plateformes (« calculer tout de tout ») : une campagne d'appels apporte ses appels, mais aussi ses impressions,
// ses ThruPlays, ses clics… Pour chacune, le coût moyen (le coût total divisé par ce total) et ce qu'un budget devrait en
// obtenir à ces coûts. Une mesure ne sort que si l'indicateur qui la porte est montré au client.
// Ce fichier ne lit rien : il sert au serveur comme au navigateur. Tout est en dinars, au prix convenu : jamais de dollars.

type MesureAnalyse = {
  // La mesure, comme la base la rend.
  cle: string
  nom: string
  famille: string
  // L'indicateur montré au client qui la porte (les mesures de TikTok suivent le leur, migrations 20261224020000 et 20261225110000).
  indicateur: string
  // Un coût au mille : impressions, personnes touchées.
  mille?: true
  // Sous le coût moyen, puis sous l'estimation.
  par: string
  unite: string
  // Ce que TikTok range sous cette mesure, quand il lui donne un autre nom.
  tiktok?: string
}

const MILLE = '1\u00a0000'
// Par famille, comme dans « Colonnes ». Les 7 actions de Meta mises en colonnes le 22/12/2026 (prospects, achats, inscriptions,
// vues de page de destination, interactions avec la publication, J’aime la Page, nouveaux contacts) : ajoutées le 25/12/2026.
const MESURES: MesureAnalyse[] = [
  { cle: 'prospects', nom: 'Prospects', famille: 'Résultats', indicateur: 'prospects', par: 'par prospect', unite: 'prospects' },
  { cle: 'achats', nom: 'Achats', famille: 'Résultats', indicateur: 'achats', par: 'par achat', unite: 'achats' },
  { cle: 'inscriptions', nom: 'Inscriptions terminées', famille: 'Résultats', indicateur: 'inscriptions', par: 'par inscription', unite: 'inscriptions' },
  { cle: 'impressions', nom: 'Impressions', famille: 'Diffusion', indicateur: 'impressions', mille: true, par: `les ${MILLE} impressions`, unite: 'impressions' },
  { cle: 'couverture', nom: 'Personnes touchées', famille: 'Diffusion', indicateur: 'couverture', mille: true, par: `les ${MILLE} personnes`, unite: 'personnes touchées' },
  { cle: 'clics_lien', nom: 'Clics sur le lien', famille: 'Clics', indicateur: 'clics_lien', par: 'par clic', unite: 'clics sur le lien' },
  { cle: 'clics', nom: 'Clics (tous)', famille: 'Clics', indicateur: 'clics', par: 'par clic', unite: 'clics' },
  { cle: 'vues_destination', nom: 'Vues de page de destination', famille: 'Clics', indicateur: 'vues_destination', par: 'par vue', unite: 'vues de page de destination' },
  { cle: 'lectures', nom: 'Lectures de la vidéo', famille: 'Vidéo', indicateur: 'lectures', par: 'par lecture', unite: 'lectures' },
  { cle: 'vues_2s', nom: 'Vues de 2 secondes', famille: 'Vidéo', indicateur: 'vues_3s', par: 'par vue', unite: 'vues de 2 secondes' },
  { cle: 'vues_3s', nom: 'Vues de 3 secondes', famille: 'Vidéo', indicateur: 'vues_3s', par: 'par vue', unite: 'vues de 3 secondes' },
  { cle: 'vues_6s', nom: 'Vues de 6 secondes', famille: 'Vidéo', indicateur: 'thruplays', par: 'par vue', unite: 'vues de 6 secondes' },
  { cle: 'thruplays', nom: 'ThruPlays', famille: 'Vidéo', indicateur: 'thruplays', par: 'par ThruPlay', unite: 'ThruPlays' },
  ...(['25', '50', '75', '95', '100'] as const).map((s): MesureAnalyse => ({ cle: `p${s}`, nom: `Vues à ${s}\u00a0%`, famille: 'Vidéo', indicateur: `p${s}`, par: 'par vue', unite: `vues à ${s}\u00a0%` })),
  { cle: 'interactions_publication', nom: 'Interactions avec la publication', famille: 'Interactions', indicateur: 'interactions_publication', par: 'par interaction', unite: 'interactions avec la publication' },
  { cle: 'reactions', nom: 'Réactions', famille: 'Interactions', indicateur: 'reactions', par: 'par réaction', unite: 'réactions', tiktok: 'j’aime' },
  { cle: 'commentaires', nom: 'Commentaires', famille: 'Interactions', indicateur: 'commentaires', par: 'par commentaire', unite: 'commentaires' },
  { cle: 'partages', nom: 'Partages', famille: 'Interactions', indicateur: 'partages', par: 'par partage', unite: 'partages' },
  { cle: 'enregistrements', nom: 'Enregistrements', famille: 'Interactions', indicateur: 'enregistrements', par: 'par enregistrement', unite: 'enregistrements' },
  { cle: 'jaime_page', nom: 'J’aime la Page', famille: 'Interactions', indicateur: 'jaime_page', par: 'par J’aime', unite: 'J’aime la Page' },
  { cle: 'abonnes', nom: 'Abonnés gagnés', famille: 'Interactions', indicateur: 'jaime_page', par: 'par abonné', unite: 'abonnés' },
  { cle: 'visites_profil', nom: 'Visites du profil', famille: 'Interactions', indicateur: 'clics', par: 'par visite', unite: 'visites du profil' },
  { cle: 'conversations', nom: 'Conversations', famille: 'Interactions', indicateur: 'conversations', par: 'par conversation', unite: 'conversations' },
  { cle: 'nouveaux_contacts', nom: 'Nouveaux contacts de messagerie', famille: 'Interactions', indicateur: 'nouveaux_contacts', par: 'par contact', unite: 'nouveaux contacts' },
  { cle: 'appels', nom: 'Appels', famille: 'Interactions', indicateur: 'appels', par: 'par appel', unite: 'appels' },
  { cle: 'appels_20s', nom: 'Appels de 20 s', famille: 'Interactions', indicateur: 'appels_20s', par: 'par appel de 20 s', unite: 'appels de 20 s' },
  { cle: 'appels_60s', nom: 'Appels d’une minute', famille: 'Interactions', indicateur: 'appels_60s', par: 'par appel d’une minute', unite: 'appels d’une minute' },
]

// Une ligne de l'analyse : ce qui a été obtenu, d'où ça vient (la ligne grise), le coût moyen écrit, et de quoi estimer.
export type LigneAnalyse = { cle: string; nom: string; obtenu: number; detail: string; coutMoyen: string; par: string; unite: string }
export type FamilleAnalyse = { nom: string; lignes: LigneAnalyse[] }
// « campagnes » : les campagnes comptées (lancées, avec un coût) ; « cout » : leur coût total, commission comprise.
export type Analyse = { cout: number; campagnes: number; familles: FamilleAnalyse[] }

// Les campagnes qui comptent : lancées, avec un budget et un coût. Une campagne sans coût connu fausserait chaque coût moyen.
export const campagnesAnalysees = (lignes: LigneCampagne[]) => lignes.filter((l) => l.lancee && l.c.budget_id && l.cout > 0)

// Une mesure d'une campagne. Suivie sur sa plateforme : ce que la base rend, tel quel (une mesure cachée n'en sort pas).
// Entrée à la main : son résultat, dans la mesure du même nom.
function mesure(l: LigneCampagne, cle: string): number {
  if (l.c.mesures) {
    const v = l.c.mesures[cle]
    const n = v === null || v === undefined ? NaN : Number(v)
    return Number.isFinite(n) ? n : 0
  }
  return (l.m as Record<string, number | undefined>)[cle] ?? 0
}

// Le type d'une campagne dans la ligne grise : « Notoriété » pour toute la notoriété, sinon ce qu'elle cherche (« Appels »).
export function typeDeCampagne(objectif: string): string {
  const parts = objectif
    .split(' · ')
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length < 2) return parts[0] ?? 'Autre'
  return parts[0] === 'Notoriété' ? parts[0] : parts[parts.length - 1]
}

const RANG: Record<string, number> = { Meta: 0, TikTok: 1 }
const ordrePlateformes = (a: string, b: string) => (RANG[a] ?? 2) - (RANG[b] ?? 2) || a.localeCompare(b, 'fr')
// « Meta », « Meta et TikTok », « Meta, TikTok et Snapchat ».
const enListe = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`)

// Les personnes touchées d'une plateforme : une seule campagne donne les siennes ; plusieurs, suivies sur Meta ou sur
// TikTok, se lisent sans doublon chez la plateforme (« ids ») ; sinon on ne sait pas les compter sans doublon.
export type BesoinPersonnes = { plateforme: string; seule: number | null; ids: string[] | null }
export function besoinsPersonnes(lignes: LigneCampagne[]): BesoinPersonnes[] {
  const parPlateforme = new Map<string, LigneCampagne[]>()
  for (const l of campagnesAnalysees(lignes)) {
    if (!(mesure(l, 'couverture') > 0)) continue
    const p = l.c.plateforme || 'Autre'
    parPlateforme.set(p, [...(parPlateforme.get(p) ?? []), l])
  }
  return [...parPlateforme.entries()].map(([plateforme, ls]) => ({
    plateforme,
    seule: ls.length === 1 ? mesure(ls[0], 'couverture') : null,
    ids: ls.length > 1 && (plateforme === 'Meta' || plateforme === 'TikTok') && ls.every((l) => l.c.mesures) ? ls.map((l) => l.c.id) : null,
  }))
}

// L'analyse des campagnes affichées. « personnes » : les personnes touchées sans doublon de chaque plateforme (null : pas
// encore lues, ou pas lisibles) ; sans elles, pas de ligne « Personnes touchées », plutôt qu'une somme qui compterait deux
// fois les mêmes personnes.
export function analyserCampagnes(lignes: LigneCampagne[], caches: string[], personnes: Record<string, number | null> | null): Analyse {
  const comptees = campagnesAnalysees(lignes)
  const cout = comptees.reduce((s, l) => s + l.cout, 0)
  const permis = new Set(indicateursAutorises(caches).map((i) => i.cle))
  const familles: FamilleAnalyse[] = []
  for (const m of MESURES) {
    if (!permis.has(m.indicateur) || !(cout > 0)) continue
    let obtenu = 0
    let detail = ''
    if (m.cle === 'couverture') {
      // Par plateforme, sans doublon ; d'une plateforme à l'autre, elles s'ajoutent (une personne touchée sur Meta et sur
      // TikTok ne se reconnaît pas d'une plateforme à l'autre).
      const parts = Object.entries(personnes ?? {})
      if (!personnes || parts.length === 0 || parts.some(([, n]) => n === null)) continue
      const montrees = (parts as [string, number][]).filter(([, n]) => n > 0).sort(([a], [b]) => ordrePlateformes(a, b))
      obtenu = montrees.reduce((s, [, n]) => s + n, 0)
      detail = montrees.map(([p, n]) => `${p} : ${nombre(n)}`).join(' · ')
    } else {
      const parType = new Map<string, number>()
      const plateformes = new Set<string>()
      for (const l of comptees) {
        const v = mesure(l, m.cle)
        if (!(v > 0)) continue
        obtenu += v
        const type = typeDeCampagne(l.c.objectif)
        parType.set(type, (parType.get(type) ?? 0) + v)
        plateformes.add(l.c.plateforme || 'Autre')
      }
      const types = [...parType.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([t, n]) => `${t} : ${nombre(n)}`)
      const noms = [...plateformes].sort(ordrePlateformes).map((p) => (p === 'TikTok' && m.tiktok ? `TikTok (${m.tiktok})` : p))
      detail = [...types, enListe(noms)].filter(Boolean).join(' · ')
    }
    if (!(obtenu > 0)) continue
    const ligne: LigneAnalyse = { cle: m.cle, nom: m.nom, obtenu, detail, coutMoyen: daPrecis((cout / obtenu) * (m.mille ? 1000 : 1)), par: m.par, unite: m.unite }
    const famille = familles.find((f) => f.nom === m.famille)
    if (famille) famille.lignes.push(ligne)
    else familles.push({ nom: m.famille, lignes: [ligne] })
  }
  return { cout, campagnes: comptees.length, familles }
}

// Ce qu'un budget devrait obtenir aux coûts d'aujourd'hui, arrondi à trois chiffres : « ≈ 7 880 000 ».
export function estimer(obtenu: number, cout: number, budget: number): string {
  if (!(budget > 0) || !(cout > 0)) return '—'
  const n = (obtenu * budget) / cout
  if (n < 1) return '< 1'
  const pas = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 2)
  return `≈ ${nombre(Math.round(n / pas) * pas)}`
}
