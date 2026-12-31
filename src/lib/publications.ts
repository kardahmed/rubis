import { jourDe } from './calculs'
import { listerCampagnes } from './donnees'
import { direEchec, etatEnvoi, raisonALaMain, type EnvoiVu } from './envoi-publications'
import { libelleStatutVideo, libelleStatutVisuel, nomPlateforme, videoReportee, type EnvoiPublication, type PageMission, type Plateforme, type Publication } from './missions'
import { createClient } from './supabase/server'

// La page Publications d'un projet (maquette validée le 22/12/2026), comme Meta Business Suite : ses publications à elle
// (organiques, ou une pub en dark post), plus, à l'affichage, les pubs liées des vidéos et des visuels (une ligne par contenu
// et par plateforme, à la date de sa première pub), les pubs du budget liées à aucun contenu (« Contenu à relier »), et les
// contenus du projet qui n'ont encore ni publication ni pub (« À planifier »).

export type Famille = 'meta' | 'tiktok' | 'autre'
export type PubDatee = { id: string; nom: string; famille: Famille; nomFamille: string; genre: 'image' | 'video' | ''; debut: string | null; actif: boolean }

// Les pubs des campagnes d'un budget avec leur plateforme et leur début : chez Meta, celui de leur ad set ; ailleurs, celui
// de leur campagne dans Rubis.
export async function pubsDatees(budgetId: string): Promise<PubDatee[]> {
  const campagnes = await listerCampagnes(budgetId)
  if (!campagnes.length) return []
  const pubs: PubDatee[] = []
  const metaIds = campagnes.map((c) => c.meta_campagne_id).filter((x): x is string => Boolean(x))
  if (metaIds.length) {
    const supabase = await createClient()
    const [ads, sets, camps] = await Promise.all([
      supabase.from('meta_ads').select('id,nom,statut,etat,adset_id,campagne_id,genre').in('campagne_id', metaIds),
      supabase.from('meta_adsets').select('id,statut,etat,debut,fin').in('campagne_id', metaIds),
      supabase.from('meta_campagnes').select('id,statut,etat,fin').in('id', metaIds),
    ])
    type Etat = { id: string; statut: string; etat: string; debut?: string | null; fin?: string | null }
    const adsets = new Map(((sets.data ?? []) as Etat[]).map((s) => [s.id, s]))
    const camp = new Map(((camps.data ?? []) as Etat[]).map((c) => [c.id, c]))
    const allume = (x: Etat | undefined) => Boolean(x && x.statut === 'ACTIVE' && (!x.fin || new Date(x.fin).getTime() > Date.now()))
    for (const a of (ads.data ?? []) as (Etat & { nom: string; adset_id: string; campagne_id: string; genre: string | null })[]) {
      const s = adsets.get(a.adset_id)
      pubs.push({
        id: a.id,
        nom: a.nom,
        famille: 'meta',
        nomFamille: 'Meta',
        genre: a.genre === 'video' || a.genre === 'image' ? a.genre : '',
        debut: s?.debut ? jourDe(s.debut) : null,
        actif: a.statut === 'ACTIVE' && allume(s) && allume(camp.get(a.campagne_id)),
      })
    }
  }
  for (const c of campagnes) {
    if (c.meta_campagne_id) continue
    const famille: Famille = c.plateforme === 'TikTok' ? 'tiktok' : 'autre'
    for (const s of c.adsets)
      for (const a of s.ads) pubs.push({ id: a.id, nom: c.nom, famille, nomFamille: c.plateforme, genre: famille === 'tiktok' ? 'video' : '', debut: c.debut, actif: c.etat === 'encours' })
  }
  return pubs
}

export type Couleur = 'publiee' | 'programmee' | 'neutre' | 'relier'
export type Categorie = 'publiee' | 'programmee' | 'prete' | 'pub' | 'relier' | 'sansdate'
export type LignePublication = {
  cle: string
  date: string | null
  heure: string
  titre: string
  trace: string
  plateformes: Plateforme[]
  format: string
  // La diffusion : organique, des pubs (combien), une pub en dark post pas encore lancée, ou rien.
  diffusion: { genre: 'organique' | 'pub' | 'darkpost' | 'aucune'; pubs: number }
  // « trace » : ce que Rubis a fait à l'envoi (« par Rubis, à 18:00 », ou la raison d'un échec).
  statut: { label: string; genre: 'ok' | 'attention' | 'alerte' | 'discret' | 'neutre'; icone: 'coche' | 'horloge' | 'calendrier' | 'megaphone' | 'alerte' | null; trace?: string }
  couleur: Couleur
  categorie: Categorie
  lien: string
  publication: Publication | null
  // L'envoi d'une publication organique (31/12/2026) : automatique, ou à la main avec sa raison (« TikTok », « Story avec
  // lien ») quand ce n'est pas un choix. Rien pour une pub.
  envoi: EnvoiPublication | null
  raison: string
}

type Contenu = { genre: 'video' | 'visuel'; page: PageMission; id: string; titre: string; trace: string; format: string; pubs: string[]; libre: boolean; statut: LignePublication['statut'] }

// Les vidéos et les visuels du projet, avec leur titre (un visuel : « Visuel 2 », son texte en dessous).
export function contenusDuProjet(pages: PageMission[]): Contenu[] {
  const contenus: Contenu[] = []
  for (const p of pages) {
    if (p.suivi) continue
    if (p.genre === 'creatives')
      for (const v of p.videos) {
        const reportee = videoReportee(v)
        contenus.push({
          genre: 'video',
          page: p,
          id: v.id,
          titre: v.titre,
          trace: '',
          format: v.format.startsWith('Reel') ? 'Reel' : v.format.startsWith('Story') ? 'Story' : 'Vidéo',
          pubs: v.pubs,
          // Rien à planifier pour une vidéo annulée, partie ailleurs ou déjà publiée.
          libre: !v.suivi && v.statut !== 'publiee',
          statut: reportee
            ? { label: v.prevue ? 'Reportée' : 'Reportée, date ouverte', genre: 'attention', icone: 'horloge' }
            : { label: libelleStatutVideo(v.statut), genre: 'discret', icone: v.statut === 'prete' ? 'coche' : null },
        })
      }
    if (p.genre === 'design')
      p.visuels.forEach((v, i) =>
        contenus.push({
          genre: 'visuel',
          page: p,
          id: v.id,
          titre: `Visuel ${i + 1}`,
          trace: `« ${v.texte.length > 64 ? `${v.texte.slice(0, 60).trimEnd()} …` : v.texte} »`,
          format: 'Post',
          pubs: v.pubs,
          libre: !v.suivi,
          statut: { label: libelleStatutVisuel(v.statut), genre: v.statut === 'livre' ? 'ok' : 'discret', icone: v.statut === 'livre' ? 'coche' : null },
        }),
      )
  }
  return contenus
}

const PAR_FAMILLE: Record<Famille, Plateforme[]> = { meta: ['facebook', 'instagram'], tiktok: ['tiktok'], autre: [] }

const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' })

// Une publication de la page en ligne du calendrier et de la liste. Dans l'espace du client : sans lien (lien vide), le
// titre de son contenu venant de la base. « envois » (de mon côté) : ce que Rubis a fait de ses envois automatiques.
export function lignePublication(p: Publication, c: { titre: string; trace: string } | undefined, lien: string, envois?: EnvoiVu[]): LignePublication {
  const publiee = p.statut === 'publiee'
  const programmee = p.statut === 'programmee'
  const envoi = envois ? etatEnvoi(p, envois) : null
  return {
    cle: `p:${p.id}`,
    date: p.date,
    heure: p.heure,
    titre: c?.titre ?? 'Sans contenu',
    trace: c?.trace ?? '',
    plateformes: p.plateformes,
    format: p.format,
    diffusion: { genre: p.diffusion === 'pub' ? 'darkpost' : 'organique', pubs: 0 },
    statut: publiee
      ? { label: p.publiee_le ? `Publiée le ${p.publiee_le.slice(8, 10)}/${p.publiee_le.slice(5, 7)}` : 'Publiée', genre: 'ok', icone: 'coche', trace: envoi?.genre === 'publiee' ? `par Rubis, à ${HEURE.format(new Date(envoi.le))}` : undefined }
      : envoi?.genre === 'echec'
        ? { label: 'Échec', genre: 'alerte', icone: 'alerte', trace: direEchec(envoi, nomPlateforme) }
        : programmee
          ? { label: 'Programmée', genre: 'neutre', icone: 'calendrier', trace: envoi?.genre === 'encours' ? 'envoi en cours' : undefined }
          : { label: 'Prête', genre: 'discret', icone: 'coche' },
    couleur: publiee ? 'publiee' : programmee ? 'programmee' : 'neutre',
    categorie: !p.date ? 'sansdate' : publiee ? 'publiee' : p.diffusion === 'pub' ? 'pub' : programmee ? 'programmee' : 'prete',
    lien,
    publication: p,
    envoi: p.diffusion === 'pub' ? null : p.envoi,
    raison: p.diffusion !== 'pub' && p.envoi === 'main' ? raisonALaMain(p) : '',
  }
}

// Le même ordre que la page : par date, puis heure, puis titre ; sans date à la fin.
export const parDatePublication = (a: LignePublication, b: LignePublication) =>
  (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.heure.localeCompare(b.heure) || a.titre.localeCompare(b.titre)

// Toutes les lignes de la page, et ce qui reste à planifier. lien(x) : l'adresse d'une fenêtre ou d'une page du projet.
export function construirePublications(
  page: PageMission,
  pages: PageMission[],
  pubs: PubDatee[],
  jour: string,
  liens: { publication: (id: string) => string; planifier: (c: { genre: 'video' | 'visuel'; page: string; id: string }) => string; contenu: (c: { genre: 'video' | 'visuel'; page: string; id: string }) => string; lier: string },
  envois?: EnvoiVu[],
): { lignes: LignePublication[]; aPlanifier: LignePublication[] } {
  const contenus = contenusDuProjet(pages)
  const trouve = (c: Publication['contenu']) => (c ? contenus.find((x) => x.genre === c.genre && x.id === c.id && x.page.id === c.page) : undefined)
  const parId = new Map(pubs.map((p) => [p.id, p]))
  const lignes: LignePublication[] = []

  // 1. Les publications de la page.
  for (const p of page.publications) lignes.push(lignePublication(p, trouve(p.contenu), liens.publication(p.id), envois))

  // 2. Les pubs liées de chaque contenu, par plateforme, à la date de la première.
  const liees = new Set<string>()
  for (const c of contenus) {
    const siennes = c.pubs.map((id) => parId.get(id)).filter((x): x is PubDatee => Boolean(x))
    siennes.forEach((x) => liees.add(x.id))
    for (const famille of ['meta', 'tiktok', 'autre'] as Famille[]) {
      const groupe = siennes.filter((x) => x.famille === famille)
      if (!groupe.length) continue
      const debut = groupe.map((x) => x.debut).filter((d): d is string => Boolean(d)).sort()[0] ?? null
      const programmee = Boolean(debut && debut > jour)
      const actif = groupe.some((x) => x.actif)
      lignes.push({
        cle: `c:${c.id}:${famille}`,
        date: debut,
        heure: '',
        titre: c.titre,
        trace: c.trace,
        plateformes: PAR_FAMILLE[famille],
        format: famille === 'tiktok' ? 'Vidéo' : c.format,
        diffusion: { genre: 'pub', pubs: groupe.length },
        statut: programmee ? { label: 'Programmée', genre: 'neutre', icone: 'calendrier' } : actif ? { label: 'En diffusion', genre: 'ok', icone: 'megaphone' } : { label: 'Terminée', genre: 'discret', icone: null },
        couleur: programmee ? 'programmee' : 'neutre',
        categorie: debut ? 'pub' : 'sansdate',
        lien: liens.contenu({ genre: c.genre, page: c.page.id, id: c.id }),
        publication: null,
        envoi: null,
        raison: '',
      })
    }
  }

  // 3. Les pubs du budget liées à aucun contenu.
  for (const x of pubs) {
    if (liees.has(x.id)) continue
    lignes.push({
      cle: `r:${x.id}`,
      date: x.debut,
      heure: '',
      titre: 'Contenu à relier',
      trace: `Pub ${x.nomFamille} sans ${x.genre === 'image' ? 'visuel' : x.genre === 'video' ? 'vidéo' : 'contenu'} du projet`,
      plateformes: PAR_FAMILLE[x.famille],
      format: '',
      diffusion: { genre: 'pub', pubs: 1 },
      statut: { label: 'À relier', genre: 'attention', icone: null },
      couleur: 'relier',
      categorie: 'relier',
      lien: liens.lier,
      publication: null,
      envoi: null,
      raison: '',
    })
  }

  // 4. Les contenus sans publication ni pub : à planifier.
  const publies = new Set(page.publications.map((p) => (p.contenu ? `${p.contenu.genre}:${p.contenu.id}` : '')))
  const aPlanifier: LignePublication[] = lignes.filter((l) => !l.date && l.publication)
  for (const c of contenus) {
    if (!c.libre || publies.has(`${c.genre}:${c.id}`) || c.pubs.some((id) => parId.has(id))) continue
    aPlanifier.push({
      cle: `a:${c.id}`,
      date: null,
      heure: '',
      titre: c.titre,
      trace: c.trace,
      plateformes: [],
      format: c.format,
      diffusion: { genre: 'aucune', pubs: 0 },
      statut: c.statut,
      couleur: 'neutre',
      categorie: 'sansdate',
      lien: liens.planifier({ genre: c.genre, page: c.page.id, id: c.id }),
      publication: null,
      envoi: null,
      raison: '',
    })
  }
  lignes.push(...aPlanifier.filter((l) => !l.publication))
  lignes.sort(parDatePublication)
  return { lignes, aPlanifier }
}

// « 15 publications : 1 publiée, 8 pubs, 2 à relier, 4 sans date ».
export function resumePublications(lignes: LignePublication[]): string {
  const n = lignes.length
  if (!n) return 'Aucune publication'
  const c: Record<Categorie, number> = { publiee: 0, programmee: 0, prete: 0, pub: 0, relier: 0, sansdate: 0 }
  for (const l of lignes) c[l.categorie]++
  const mots: [Categorie, string, string][] = [
    ['publiee', 'publiée', 'publiées'],
    ['programmee', 'programmée', 'programmées'],
    ['prete', 'prête', 'prêtes'],
    ['pub', 'pub', 'pubs'],
    ['relier', 'à relier', 'à relier'],
    ['sansdate', 'sans date', 'sans date'],
  ]
  const detail = mots.filter(([k]) => c[k]).map(([k, un, plusieurs]) => `${c[k]} ${c[k] > 1 ? plusieurs : un}`)
  return `${n} ${n > 1 ? 'publications' : 'publication'}${detail.length ? ` : ${detail.join(', ')}` : ''}`
}
