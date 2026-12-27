import Link from 'next/link'
import { Fragment } from 'react'
import { MenuColonnes, type ApercuLigne } from '@/components/MenuColonnes'
import { MenuFiltre } from '@/components/MenuFiltre'
import { Remarque } from '@/components/plan'
import { Entete, Icone, Message, classeBouton } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { MESURES, colonnesAffichees, colonnesDuTableau, demandePlus } from '@/lib/colonnes'
import { lireReperes } from '@/lib/donnees-reperes'
import { lireBuying, lireChiffresAvant, lireNiveau, lireParents, periodeAvant, periodeDe, type LigneBuying, type LigneNiveau } from '@/lib/donnees-buying'
import { lireReglagesColonnes, lireSommes, type Plus } from '@/lib/donnees-colonnes'
import { direDates, paramsPeriode } from '@/lib/periodes'
import { BADGES_SEGMENT, REPARTITIONS, lireRepartition, type BadgeSegment } from '@/lib/repartitions'
import { ChoixDates } from '@/components/ChoixDates'
import { aujourdhui } from '@/lib/calculs'
import { diffusionMeta, objectifMeta } from '@/lib/meta-libelles'
import { ColGroupe, EnTetes, LigneCampagne, LigneSomme, LigneTotal, Segments, TableNiveau, TitreTri, estTriable, gestionnaire, planColonnes, sacDe, valeurMesure, valeurTri, type Groupe, type Tri } from './tableau'
import { CorpsTiktok, OngletsPlateforme } from './tiktok'
import { PoigneeColonne } from '@/components/LargeurColonnes'
import { largeurTotale } from '@/lib/largeurs'
import { compterCampagnesTiktok } from '@/lib/donnees-buying-tiktok'
import { FraicheurLecture } from '@/components/FraicheurLecture'
import { fraicheur } from '@/lib/fraicheur'
import { createClient } from '@/lib/supabase/server'

// Regroupement (ligne 3, maquette validée le 15/12/2026). Client et Bon de commande n'existent que dans Rubis.
const GROUPES: [string, string][] = [
  ['client', 'Client'],
  ['bc', 'Bon de commande'],
  ['objectif', 'Objectif'],
  ['diffusion', 'Diffusion'],
  ['compte', 'Compte pub'],
]
const STATUTS: Record<LigneBuying['statut'], string> = { brouillon: 'Brouillon', active: 'Active', pause: 'En pause', terminee: 'Terminée' }

const VUES: [string, string][] = [
  ['', 'Toutes les campagnes'],
  ['actives', 'Actives'],
  ['brouillons', 'Brouillons'],
  ['pause', 'En pause'],
  ['non-attribuees', 'Non attribuées'],
  ['diffuse', 'A été diffusé'],
  ['terminees', 'Terminées'],
]

// Media buying : tout ce qui est chez Meta, comme dans le gestionnaire de pubs. Les brouillons du planning arrivent ici ;
// je publie, je pilote (interrupteur, arrêter), et j'attribue à un bon de commande ce qui a été créé directement chez Meta.
const ATTRIBUEE: Record<string, string> = {
  renommee: 'Campagne attribuée : elle est dans le plan du bon de commande, et son nom a changé chez Meta.',
  ok: 'Campagne attribuée : elle est dans le plan du bon de commande. Meta n’a pas accepté le nouveau nom : elle garde son ancien nom chez Meta.',
  interne: 'Campagne attribuée à toi : sa dépense est comptée, elle ne sera jamais facturée.',
  rattachee: 'Campagne rattachée au client, sans bon de commande.',
}

export type ParamsBuying = Record<string, string | string[] | undefined>

// Le corps de Media buying : la page, ou l'onglet Ads de la fiche d'un client (« client » : son id ; ses campagnes seules,
// sans ce qui sert à attribuer, et les liens restent sur sa fiche).
export async function CorpsMediaBuying({ sp, client = '' }: { sp: ParamsBuying; client?: string }) {
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  // L'onglet TikTok (maquette validée le 24/12/2026) : la même page, pour ce qui est chez TikTok.
  if (un(sp.plateforme) === 'tiktok') return <CorpsTiktok sp={sp} client={client} />
  // Sur la fiche d'un client (onglet Ads, maquette validée le 17/12/2026) : ses campagnes seules, et les liens restent sur sa fiche.
  const base = client ? `/clients/${client}` : '/media-buying'
  const vues = client ? VUES.filter(([v]) => v !== 'non-attribuees') : VUES
  const vue = vues.some(([v]) => v === un(sp.vue)) ? un(sp.vue) : ''
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au))
  const q = un(sp.q).trim()
  const compteChoisi = un(sp.compte)
  const niveau = un(sp.niveau) === 'adsets' ? 'adsets' : un(sp.niveau) === 'ads' ? 'ads' : ''
  const liste = (v: string) => v.split(',').filter((x) => /^\d{1,32}$/.test(x))
  // La répartition demandée, et si Rubis a ces chiffres à ce niveau (campagne, ad set ou pub).
  const repChoisie = REPARTITIONS.find((r) => r.cle === un(sp.rep)) ?? null
  const niveauRep = niveau === 'adsets' ? 'adset' : niveau === 'ads' ? 'ad' : 'campagne'
  const rep = repChoisie && repChoisie.niveaux.includes(niveauRep) ? repChoisie : null
  const grp = GROUPES.find(([g]) => g === un(sp.grp))?.[0] ?? ''
  // Comparer à la période d'avant (ligne 5) : la même durée, juste avant. « Depuis le début » n'en a pas.
  const comparer = un(sp.comparer) === '1'
  const avantPeriode = comparer ? periodeAvant(periode) : null
  const plies = grp ? un(sp.plie).split(',').filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)) : []
  // Le tri d'une colonne (16/12/2026) : la clé est vérifiée plus bas, contre les colonnes affichées.
  const triDemande = /^[A-Za-z0-9_:-]{1,80}$/.test(un(sp.tri)) ? un(sp.tri) : ''
  const sensDemande: 'asc' | 'desc' = un(sp.sens) === 'asc' ? 'asc' : 'desc'
  const sel = liste(un(sp.sel))
  const selas = liste(un(sp.selas))
  const [toutes, nTiktok] = await Promise.all([lireBuying(periode), compterCampagnesTiktok(client)])
  const duClient = client ? toutes.filter((l) => (l.plan?.budget.client_id ?? l.rattache?.client_id) === client) : toutes
  // Mes repères maison (ligne 7) : ils notent chaque coût par résultat, Bon, Normal ou Cher.
  const reperes = await lireReperes(toutes.flatMap((l) => (l.meta ? [l.meta] : [])))
  // Cocher une pub coche toute seule sa campagne et son ad set (maquette validée le 15/12/2026) : « sel » et « selas » gardent
  // ce qui est coché à la main, et ce qui vient des pubs cochées s'y ajoute à l'affichage.
  const pubsDemandees = liste(un(sp.selad))
  const parentsCoches = pubsDemandees.length || selas.length ? await lireParents(pubsDemandees, selas) : { ads: new Map<string, { campagne: string; adset: string }>(), adsets: new Map<string, string>() }
  const selad = pubsDemandees.filter((id) => parentsCoches.ads.has(id))
  const campagnesCochees = [...new Set([...sel, ...selad.map((id) => parentsCoches.ads.get(id)!.campagne)])]
  const adsetsCoches = [...new Set([...selas, ...selad.map((id) => parentsCoches.ads.get(id)!.adset)])]
  const comptes = [...new Map(duClient.flatMap((l) => (l.meta ? [[l.meta.compte.id, l.meta.compte] as const] : []))).values()]
  const duCompte = duClient.filter((l) => !compteChoisi || l.meta?.compte.id === compteChoisi)
  // L'heure des chiffres (maquette validée le 27/12/2026) : le compte choisi, sinon les comptes qui diffusent, sinon tous.
  const diffusent = [...new Set(duClient.filter((l) => l.statut === 'active' && l.meta).map((l) => l.meta!.compte.id))]
  const concernes = compteChoisi ? [compteChoisi] : diffusent.length ? diffusent : comptes.map((c) => c.id)
  const frais = await fraicheur(await createClient(), 'meta', concernes, !periode.depuis)
  const cherchees = duCompte.filter((l) => {
    if (!q) return true
    const t = [l.meta?.nom, l.plan?.nom, l.plan?.client_nom, l.plan ? nomBudget(l.plan.budget) : '', l.meta ? objectifMeta(l.meta.objectif) : l.plan?.objectif].join(' ').toLowerCase()
    return t.includes(q.toLowerCase())
  })
  const nonAttribuee = (l: LigneBuying) => !!l.meta && !l.plan && !l.interne && !l.rattache
  const dans = (v: string) =>
    cherchees.filter((l) =>
      v === 'actives' ? l.statut === 'active' : v === 'brouillons' ? l.statut === 'brouillon' : v === 'pause' ? l.statut === 'pause' : v === 'terminees' ? l.statut === 'terminee' : v === 'non-attribuees' ? nonAttribuee(l) : v === 'diffuse' ? (l.chiffres?.impressions ?? 0) > 0 : true,
    )
  const affichees = dans(vue)
  // À attribuer : créées directement chez Meta, et qui tournent ou ont dépensé ces 30 derniers jours.
  const aAttribuer = duCompte.filter((l) => nonAttribuee(l) && (l.statut === 'active' || (l.meta?.cree_le ?? '') >= periodeDe('30').depuis!))
  const brouillons = duCompte.filter((l) => l.statut === 'brouillon')
  const adresse = (o: { vue?: string; niveau?: string; sel?: string[]; selas?: string[]; selad?: string[]; rep?: string; grp?: string; plie?: string[]; tri?: string; sens?: 'asc' | 'desc' }) => {
    const p = new URLSearchParams()
    const v = o.vue ?? vue
    const n = o.niveau ?? niveau
    const s1 = o.sel ?? sel
    const s2 = o.selas ?? selas
    const s3 = o.selad ?? selad
    if (v) p.set('vue', v)
    for (const [k, x] of paramsPeriode(periode)) p.set(k, x)
    if (q) p.set('q', q)
    if (compteChoisi) p.set('compte', compteChoisi)
    if (n) p.set('niveau', n)
    if (s1.length) p.set('sel', s1.join(','))
    if (s2.length) p.set('selas', s2.join(','))
    if (s3.length) p.set('selad', s3.join(','))
    const r = o.rep ?? repChoisie?.cle ?? ''
    if (r) p.set('rep', r)
    const g = o.grp ?? grp
    if (g) p.set('grp', g)
    if (comparer) p.set('comparer', '1')
    // Changer de regroupement déplie tout.
    const pl = o.plie ?? (o.grp === undefined ? plies : [])
    if (g && pl.length) p.set('plie', pl.join(','))
    const t = o.tri ?? triDemande
    if (t) {
      p.set('tri', t)
      p.set('sens', o.sens ?? sensDemande)
    }
    const s = p.toString()
    return `${base}${s ? `?${s}` : ''}`
  }
  // Onglet Ad sets : ceux des campagnes cochées (à la main ou par une pub), sinon de toutes les campagnes affichées.
  // Onglet Ads : celles des ad sets cochés à la main, sinon des campagnes cochées à la main, sinon toutes. La liste ne se resserre
  // donc pas quand on coche une pub, et une pub cochée reste toujours visible.
  const metaDe = (source: LigneBuying[], ids: string[]) => source.flatMap((l) => (l.meta && ids.includes(l.meta.id) ? [l.meta] : []))
  const toutesAffichees = affichees.flatMap((l) => (l.meta ? [l.meta] : []))
  const baseAdsets = campagnesCochees.length ? metaDe(cherchees, campagnesCochees) : toutesAffichees
  const baseAds = sel.length ? metaDe(cherchees, sel) : toutesAffichees
  const dansBaseAds = new Set(baseAds.map((c) => c.id))
  const campagnesDesPubs = metaDe(toutes, selad.map((id) => parentsCoches.ads.get(id)!.campagne)).filter((c) => !dansBaseAds.has(c.id))
  const lues = niveau === 'adsets' ? await lireNiveau('adset', baseAdsets, periode) : niveau === 'ads' ? await lireNiveau('ad', [...baseAds, ...campagnesDesPubs], periode) : []
  const lignesNiveau = niveau === 'ads' ? lues.filter((l) => selad.includes(l.id) || (dansBaseAds.has(l.campagne.id) && (selas.length === 0 || selas.includes(l.adset?.id ?? '')))) : lues
  const basculer = (liste: string[], id: string) => (liste.includes(id) ? liste.filter((x) => x !== id) : [...liste, id])
  // Décocher une campagne décoche ses ad sets et ses pubs ; décocher un ad set décoche ses pubs.
  const lienCampagne = (id: string) =>
    campagnesCochees.includes(id)
      ? adresse({ sel: sel.filter((x) => x !== id), selas: selas.filter((x) => parentsCoches.adsets.get(x) !== id), selad: selad.filter((x) => parentsCoches.ads.get(x)!.campagne !== id) })
      : adresse({ sel: [...sel, id] })
  const lienAdset = (id: string) => (adsetsCoches.includes(id) ? adresse({ selas: selas.filter((x) => x !== id), selad: selad.filter((x) => parentsCoches.ads.get(x)!.adset !== id) }) : adresse({ niveau: 'ads', selas: [...selas, id] }))
  const lienAd = (id: string) => adresse({ selad: basculer(selad, id) })
  // Les colonnes choisies (préréglage de Rubis, un des miens, ou cochées à la main) : les mêmes sur les trois onglets.
  const { reglages, miens, indicateurs, largeurs } = await lireReglagesColonnes()
  const affiche = colonnesAffichees(reglages, miens, indicateurs)
  const cols = colonnesDuTableau(affiche.cles, niveauRep, indicateurs)
  // Les sommes Vidéo et Interactions ne se lisent que si une colonne affichée en a besoin.
  const campagnesLues = niveau === 'adsets' ? baseAdsets : niveau === 'ads' ? [...baseAds, ...campagnesDesPubs] : toutesAffichees
  // Une lecture qui échoue ne casse pas l'écran : ces colonnes restent vides, et une remarque le dit.
  let sommesEnPanne = false
  const plusDe = demandePlus(affiche.cles, indicateurs)
    ? await lireSommes(niveauRep, periode, campagnesLues.map((c) => c.id)).catch(() => {
        sommesEnPanne = true
        return new Map<string, Plus>()
      })
    : null
  const ligneDe = new Map(toutes.flatMap((l) => (l.meta ? [[l.meta.id, l] as const] : [])))
  // La période d'avant : les mêmes chiffres, pour dire de combien chacun a bougé.
  const chiffresAvant = avantPeriode ? await lireChiffresAvant(niveauRep, campagnesLues, avantPeriode) : null
  const plusAvant = avantPeriode && plusDe ? await lireSommes(niveauRep, avantPeriode, campagnesLues.map((c) => c.id)).catch(() => new Map<string, Plus>()) : null
  const sacAvant = (id: string, devise: string) => (chiffresAvant ? sacDe(chiffresAvant.get(id) ?? null, devise, plusAvant?.get(id) ?? null) : undefined)
  const lienPourquoi = (id: string) => `/media-buying/pourquoi?${new URLSearchParams([['niveau', niveauRep], ['id', id], ...paramsPeriode(periode), ['retour', adresse({}).split('?')[1] ?? ''], ...(client ? [['client', client] as [string, string]] : [])]).toString()}`
  // La première ligne qui a des chiffres : la fenêtre « Créer un indicateur » y montre ce que donne la formule.
  const premiere = niveau ? lignesNiveau.find((l) => l.chiffres) : affichees.find((l) => l.meta && l.chiffres)
  let apercu: ApercuLigne | null = null
  if (premiere) {
    const campagne = 'campagne' in premiere ? premiere.campagne.id : premiere.meta!.id
    const id = 'campagne' in premiere ? premiere.id : premiere.meta!.id
    const plus = (plusDe ?? (await lireSommes(niveauRep, periode, [campagne]).catch(() => new Map<string, Plus>()))).get(id) ?? null
    const sac = sacDe(premiere.chiffres, 'campagne' in premiere ? premiere.devise : premiere.meta!.compte.devise, plus)
    if (sac) apercu = { nom: ('campagne' in premiere ? premiere.nom : premiere.meta!.nom) || 'la première ligne', valeurs: Object.fromEntries(MESURES.map(([m]) => [m, valeurMesure(sac, m)])) }
  }
  // Les segments de chaque ligne affichée. Peu de lignes : tous les segments ; sinon les plus gros, et le reste regroupé.
  const parents = niveau ? lignesNiveau.map((l) => ({ id: l.id, devise: l.devise })) : affichees.flatMap((l) => (l.meta ? [{ id: l.meta.id, devise: l.meta.compte.devise }] : []))
  const repartition = rep ? await lireRepartition(rep.cle, niveauRep, parents, periode, parents.length <= 3) : null
  const segmentsDe = (id: string) => repartition?.segments.get(id) ?? []
  const decision = !!rep?.badges
  // Regroupement : les lignes rangées par client, bon de commande, objectif, diffusion ou compte pub. Les groupes attribués
  // d'abord, du plus dépensier au moins dépensier ; « Non attribuées » à la fin.
  const groupeDe = (l: LigneBuying | undefined, diffusion: { cle: string; nom: string }): { cle: string; nom: string; ton?: 'attention'; rang: number } => {
    const sans = l?.interne ? { cle: 'interne', nom: 'Interne, mes campagnes', rang: 1 } : { cle: 'libre', nom: 'Non attribuées', ton: 'attention' as const, rang: 2 }
    if (grp === 'client') return l?.plan ? { cle: `c-${l.plan.budget.client_id}`, nom: l.plan.client_nom, rang: 0 } : l?.rattache ? { cle: `c-${l.rattache.client_id}`, nom: l.rattache.client_nom, rang: 0 } : sans
    if (grp === 'bc') return l?.plan ? { cle: `b-${l.plan.budget.id}`, nom: `${nomBudget(l.plan.budget)} · ${l.plan.client_nom}`, rang: 0 } : l?.rattache ? { cle: `r-${l.rattache.client_id}`, nom: `Sans bon de commande · ${l.rattache.client_nom}`, rang: 0 } : sans
    if (grp === 'objectif') return l?.meta ? { cle: `o-${l.meta.objectif || 'aucun'}`, nom: objectifMeta(l.meta.objectif), rang: 0 } : { cle: 'o-plan', nom: l?.plan?.objectif || 'Sans objectif', rang: 0 }
    if (grp === 'compte') return l?.meta ? { cle: `a-${l.meta.compte.id}`, nom: `${l.meta.compte.nom || l.meta.compte.id} (${l.meta.compte.devise})`, rang: 0 } : { cle: 'a-aucun', nom: 'Pas encore chez Meta', rang: 1 }
    return { ...diffusion, rang: 0 }
  }
  const grouper = <T,>(lignes: T[], lire: (l: T) => { cle: string; nom: string; ton?: 'attention'; rang: number }, dollars: (l: T) => number): Groupe<T>[] => {
    const parCle = new Map<string, Groupe<T> & { rang: number; total: number }>()
    for (const l of lignes) {
      const g = lire(l)
      const groupe = parCle.get(g.cle) ?? { cle: g.cle, nom: g.nom, ton: g.ton, rang: g.rang, total: 0, lignes: [] }
      groupe.lignes.push(l)
      groupe.total += dollars(l)
      parCle.set(g.cle, groupe)
    }
    return [...parCle.values()].sort((a, b) => a.rang - b.rang || b.total - a.total || a.nom.localeCompare(b.nom))
  }
  const sacCampagne = (l: LigneBuying) => sacDe(l.chiffres, l.meta?.compte.devise ?? 'USD', l.meta ? (plusDe?.get(l.meta.id) ?? null) : null)
  // Le tri d'une colonne : les lignes se rangent par ce chiffre, dans leur groupe s'il y en a. Une ligne sans chiffre va en bas,
  // dans les deux sens. Sans tri : l'ordre de Rubis (ce qui diffuse d'abord, puis la plus grosse dépense).
  // La largeur de chaque colonne des campagnes (26/12/2026) : la mienne, sinon celle de départ.
  const planCampagnes = planColonnes({ largeurs, coche: true, nom: 'Campagne', departNom: 320, decision, cols, tri: estTriable })
  const colTri = triDemande === 'nom' ? null : (cols.find((c) => c.cle === triDemande && estTriable(c)) ?? null)
  const triCle = triDemande === 'nom' ? 'nom' : (colTri?.cle ?? '')
  // Les actives restent toujours en haut, même triées par une colonne (demandé le 27/12/2026) : le tri range les actives entre
  // elles, puis le reste.
  const classer = <T,>(lignes: T[], valeur: (l: T) => number | string | null, actif: (l: T) => boolean): T[] => {
    if (!triCle) return lignes
    const signe = sensDemande === 'asc' ? 1 : -1
    return lignes
      .map((l) => ({ l, v: valeur(l), a: actif(l) }))
      .sort((a, b) => {
        if (a.a !== b.a) return Number(b.a) - Number(a.a)
        if (a.v === null || b.v === null) return Number(a.v === null) - Number(b.v === null)
        return (typeof a.v === 'string' || typeof b.v === 'string' ? String(a.v).localeCompare(String(b.v), 'fr', { numeric: true, sensitivity: 'base' }) : a.v - b.v) * signe
      })
      .map((x) => x.l)
  }
  const RANG_STATUT = { active: 3, pause: 2, brouillon: 1, terminee: 0 }
  const rangEtat = (e: string) => (e === 'ACTIVE' ? 5 : ['PENDING_REVIEW', 'IN_PROCESS', 'PREAPPROVED'].includes(e) ? 4 : ['WITH_ISSUES', 'DISAPPROVED', 'PENDING_BILLING_INFO'].includes(e) ? 3 : e.endsWith('PAUSED') ? 2 : e === 'ARCHIVED' ? 1 : 0)
  const campagnesTriees = classer(
    affichees,
    (l) =>
      triCle === 'nom' ? l.meta?.nom || l.plan?.nom || null : triCle === 'diffusion' ? RANG_STATUT[l.statut] : triCle === 'debut' ? (l.meta?.debut ?? l.plan?.debut ?? null) : triCle === 'fin' ? (l.meta?.fin ?? (l.plan?.etat === 'terminee' ? (l.plan.arretee_le ?? null) : null)) : colTri ? valeurTri(colTri, sacCampagne(l)) : null,
    (l) => l.statut === 'active',
  )
  const niveauTrie = classer<LigneNiveau>(
    lignesNiveau,
    (l) => (triCle === 'nom' ? l.nom || null : triCle === 'diffusion' ? rangEtat(l.etat) : triCle === 'debut' ? l.debut : triCle === 'fin' ? l.fin : colTri ? valeurTri(colTri, sacDe(l.chiffres, l.devise, plusDe?.get(l.id) ?? null)) : null),
    (l) => l.etat === 'ACTIVE',
  )
  // Un clic sur un titre : du plus grand au plus petit (un nom : de A à Z), puis l'inverse, puis retour à l'ordre de Rubis.
  const lienTri = (cle: string) => {
    const premier: 'asc' | 'desc' = cle === 'nom' ? 'asc' : 'desc'
    if (triCle !== cle) return adresse({ tri: cle, sens: premier })
    return sensDemande === premier ? adresse({ tri: cle, sens: premier === 'asc' ? 'desc' : 'asc' }) : adresse({ tri: '' })
  }
  const tri: Tri = { cle: triCle, sens: sensDemande, lien: lienTri }
  // L'interrupteur d'un ad set ou d'une pub : la fenêtre qui envoie l'ordre à Meta, puis relit Meta.
  const lienPilote = (l: LigneNiveau) => `/media-buying/piloter?${new URLSearchParams([['niveau', niveau === 'adsets' ? 'adset' : 'ad'], ['id', l.id], ['retour', adresse({}).split('?')[1] ?? ''], ...(client ? [['client', client] as [string, string]] : [])]).toString()}`
  const groupesCampagnes = grp && !niveau ? grouper(campagnesTriees, (l) => groupeDe(l, { cle: `d-${l.statut}`, nom: STATUTS[l.statut] }), (l) => l.chiffres?.dollars ?? 0) : null
  const groupesNiveau = grp && niveau ? grouper<LigneNiveau>(niveauTrie, (l) => groupeDe(ligneDe.get(l.campagne.id), { cle: `d-${l.etat || 'aucun'}${l.etat === 'ACTIVE' && l.apprentissage ? `-${l.apprentissage}` : ''}`, nom: diffusionMeta(l.etat, { masculin: niveau === 'adsets', apprentissage: l.apprentissage }).label }), (l) => l.chiffres?.dollars ?? 0) : null
  const lienGroupe = (cle: string) => adresse({ plie: basculer(plies, cle) })
  // Le premier jour dont Meta garde encore les répartitions.
  const treizeMois = new Date(Date.parse(`${aujourdhui()}T00:00:00Z`) - 395 * 86400000).toISOString().slice(0, 10)
  return (
    <>
      {!client && <Entete titre="Media buying" sous="Tout ce qui est chez Meta et TikTok. Les brouillons du planning arrivent ici, ou tu crées directement et tu attribues après. Tu publies, puis tu pilotes." />}
      {!client && ATTRIBUEE[un(sp.attribuee)] && <Message genre="ok">{ATTRIBUEE[un(sp.attribuee)]}</Message>}
      <OngletsPlateforme actif="meta" base={base} meta={duClient.length} tiktok={nTiktok} />

      <div className="ligne buying-barre">
        {comptes.length > 1 && (
          <form action={base} className="ligne buying-comptes" style={{ gap: 8 }}>
            {vue && <input type="hidden" name="vue" value={vue} />}
            {repChoisie && <input type="hidden" name="rep" value={repChoisie.cle} />}
            {grp && <input type="hidden" name="grp" value={grp} />}
            {comparer && <input type="hidden" name="comparer" value="1" />}
            {triDemande && <input type="hidden" name="tri" value={triDemande} />}
            {triDemande && <input type="hidden" name="sens" value={sensDemande} />}
            {paramsPeriode(periode).map(([k, x]) => (
              <input key={k} type="hidden" name={k} value={x} />
            ))}
            <select name="compte" className="choix" defaultValue={compteChoisi} aria-label="Compte pub">
              <option value="">Tous les comptes pub</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom || c.id} (act_{c.id}, {c.devise})
                </option>
              ))}
            </select>
            <button type="submit" className={classeBouton()}>
              Afficher
            </button>
          </form>
        )}
        {comptes.length === 1 && (
          <span className="buying-etiquette">
            <Icone nom="carte" taille={16} />
            {comptes[0].nom || comptes[0].id} (act_{comptes[0].id}, {comptes[0].devise})
          </span>
        )}
        <span style={{ flex: 1 }} />
        <FraicheurLecture key={`${frais.lu}|${frais.reprise}`} plateforme="meta" comptes={frais.comptes.length ? frais.comptes : concernes} maximum={!periode.depuis} lu={frais.lu} reprise={frais.reprise} />
        {brouillons.length > 0 && (
          <Link href={brouillons.length === 1 && brouillons[0].plan ? `/campagnes/envoyer/${brouillons[0].plan.id}` : adresse({ vue: 'brouillons' })} className={classeBouton('principal')}>
            <Icone nom="envoi" />
            Vérifier et publier ({brouillons.length})
          </Link>
        )}
      </div>

      <nav className="ligne buying-filtres" aria-label="Filtrer les campagnes">
        {vues.map(([v, label]) => {
          const n = dans(v).length
          return (
            <Link key={v} href={adresse({ vue: v })} className={`buying-filtre${vue === v ? ' actif' : ''}`} aria-current={vue === v ? 'true' : undefined} scroll={false}>
              {label}
              {v === 'non-attribuees' && n > 0 ? <span className="buying-nombre">{n}</span> : v ? <span className="sous">{n}</span> : null}
            </Link>
          )
        })}
      </nav>

      <form action={base} className="buying-recherche">
        {vue && <input type="hidden" name="vue" value={vue} />}
        {paramsPeriode(periode).map(([k, x]) => (
              <input key={k} type="hidden" name={k} value={x} />
            ))}
        {compteChoisi && <input type="hidden" name="compte" value={compteChoisi} />}
        {repChoisie && <input type="hidden" name="rep" value={repChoisie.cle} />}
        {grp && <input type="hidden" name="grp" value={grp} />}
        {comparer && <input type="hidden" name="comparer" value="1" />}
        {triDemande && <input type="hidden" name="tri" value={triDemande} />}
        {triDemande && <input type="hidden" name="sens" value={sensDemande} />}
        <Icone nom="recherche" />
        <input type="search" name="q" defaultValue={q} placeholder="Rechercher par nom, client, bon de commande ou objectif" aria-label="Rechercher" />
      </form>

      {!client && aAttribuer.length > 0 && (
        <div className="buying-alerte">
          <Icone nom="alerte" />
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>
              {aAttribuer.length} campagne{aAttribuer.length > 1 ? 's' : ''} créée{aAttribuer.length > 1 ? 's' : ''} chez Meta sans bon de commande
            </b>{' '}
            <span className="sous">· rattache-les à un bon de commande pour que leur dépense soit comptée et facturée</span>
          </span>
          <Link href={adresse({ vue: 'non-attribuees' })} className={classeBouton('principal')}>
            Attribuer
          </Link>
        </div>
      )}

      <section className="bloc buying">
        <div className="ligne buying-onglets">
          <Link href={adresse({ niveau: '' })} className={`buying-onglet${niveau === '' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="megaphone" taille={16} />
            Campagnes
            {campagnesCochees.length > 0 ? (
              <span className="buying-selection">
                {campagnesCochees.length} sélectionnée{campagnesCochees.length > 1 ? 's' : ''}
              </span>
            ) : (
              <span className="sous">{affichees.length}</span>
            )}
          </Link>
          {(campagnesCochees.length > 0 || adsetsCoches.length > 0) && (
            <Link href={adresse({ sel: [], selas: [], selad: [] })} className="lien petit" aria-label="Tout décocher" scroll={false}>
              ✕
            </Link>
          )}
          <Link href={adresse({ niveau: 'adsets' })} className={`buying-onglet${niveau === 'adsets' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="tableau" taille={16} />
            {adsetsCoches.length === 0 && campagnesCochees.length ? `Ad sets pour ${campagnesCochees.length} campagne${campagnesCochees.length > 1 ? 's' : ''}` : 'Ad sets'}
            {adsetsCoches.length > 0 && (
              <span className="buying-selection">
                {adsetsCoches.length} sélectionné{adsetsCoches.length > 1 ? 's' : ''}
              </span>
            )}
          </Link>
          <Link href={adresse({ niveau: 'ads' })} className={`buying-onglet${niveau === 'ads' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="image" taille={16} />
            {selad.length ? 'Ads' : selas.length ? `Ads pour ${selas.length} ad set${selas.length > 1 ? 's' : ''}` : sel.length ? `Ads pour ${sel.length} campagne${sel.length > 1 ? 's' : ''}` : 'Ads'}
            {selad.length > 0 && (
              <span className="buying-selection">
                {selad.length} sélectionnée{selad.length > 1 ? 's' : ''}
              </span>
            )}
          </Link>
          <span style={{ flex: 1 }} />
          <ChoixDates chemin={base} autres={adresse({}).split('?')[1] ?? ''} cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={aujourdhui()} comparer={!!avantPeriode} compare={avantPeriode?.depuis ? `comparé au${avantPeriode.depuis === avantPeriode.jusqua ? '' : 'x'} ${direDates(avantPeriode.depuis, avantPeriode.jusqua)}` : undefined} />
        </div>
        <div className="ligne buying-outils">
          {comptes.length > 0 && (
            <a href={gestionnaire(compteChoisi || comptes[0].id)} target="_blank" rel="noreferrer" className={classeBouton('principal')}>
              <Icone nom="plus" />
              Créer
            </a>
          )}
          {!client && duCompte.some(nonAttribuee) && (
            <Link href="/media-buying/attribuer-lot" className={classeBouton()}>
              Attribuer en lot
            </Link>
          )}
          {!client && <span className="petit buying-aide">Créée chez Meta, elle arrive ici à la prochaine lecture, « Non attribuée » : tu l’attribues ensuite à un bon de commande.</span>}
          <div className="ligne buying-menus">
          <MenuColonnes actuel={affiche} miens={miens} indicateurs={indicateurs} premiere={niveau === 'adsets' ? 'Ad set' : niveau === 'ads' ? 'Ad' : 'Campagne'} apercu={apercu} largeursReglees={Object.keys(largeurs).length > 0} />
          <MenuFiltre
            label="Répartition"
            valeur={rep?.nom ?? 'Aucune'}
            actif={!!rep}
            radio
            droite
            choix={[
              { label: 'Aucune', href: adresse({ rep: '' }), on: !rep },
              ...REPARTITIONS.filter((r) => r.niveaux.includes(niveauRep)).map((r, i, l) => ({ label: r.nom, href: adresse({ rep: r.cle }), on: rep?.cle === r.cle, groupe: l[i - 1]?.groupe === r.groupe ? undefined : r.groupe })),
            ]}
          />
          <MenuFiltre
            label="Regroupement"
            valeur={GROUPES.find(([g]) => g === grp)?.[1] ?? 'Aucun'}
            actif={!!grp}
            radio
            droite
            choix={[{ label: 'Aucun', href: adresse({ grp: '' }), on: !grp }, ...GROUPES.map(([g, nom]) => ({ label: nom, href: adresse({ grp: g }), on: grp === g }))]}
          />
          </div>
        </div>
        {niveau === 'ads' && selad.length > 0 && (
          <p className="buying-bandeau">
            {selad.length === 1 ? 'Tu as coché 1 ad : sa campagne et son ad set sont cochés tout seuls.' : `Tu as coché ${selad.length} ads : leur campagne et leur ad set sont cochés tout seuls.`} Décocher la campagne décoche ses ad sets et ses ads.
          </p>
        )}
        {niveau ? (
          <TableNiveau tri={tri} pilote={lienPilote} lignes={niveauTrie} niveau={niveau} coche={niveau === 'adsets' ? { ids: adsetsCoches, lien: lienAdset } : { ids: selad, lien: lienAd }} segmentsDe={segmentsDe} decision={decision} cols={cols} plusDe={plusDe} campagneDe={(id) => ligneDe.get(id)} groupes={groupesNiveau ? { liste: groupesNiveau, plies, lien: lienGroupe } : null} avantDe={chiffresAvant ? (l) => sacAvant(l.id, l.devise) ?? null : undefined} pourquoi={avantPeriode ? lienPourquoi : undefined} repereDe={reperes.de} largeurs={largeurs} />
        ) : affichees.length === 0 ? (
          <p className="sous" style={{ padding: 20 }}>
            {!client && toutes.length === 0 ? 'Aucune campagne chez Meta pour l’instant. Relie un compte pub dans Mes informations, Meta.' : 'Aucune campagne ne correspond.'}
          </p>
        ) : (
          <div className="tableau buying-table">
            <table className="reglable" style={{ width: largeurTotale(planCampagnes), minWidth: '100%' }}>
              <ColGroupe plan={planCampagnes} />
              <thead>
                <tr>
                  <th scope="col">
                    <span className="hors-ecran">Cocher</span>
                  </th>
                  <th scope="col">
                    <span className="hors-ecran">Allumée</span>
                  </th>
                  <th scope="col" aria-sort={tri.cle === 'nom' ? (tri.sens === 'asc' ? 'ascending' : 'descending') : undefined}>
                    <TitreTri cle="nom" nom="Campagne" tri={tri} texte />
                    <PoigneeColonne cle="nom" nom="Campagne" plateforme="meta" />
                  </th>
                  {decision && (
                    <th scope="col">
                      Décision
                      <PoigneeColonne cle="decision" nom="Décision" plateforme="meta" />
                    </th>
                  )}
                  <EnTetes cols={cols} tri={tri} />
                </tr>
              </thead>
              <tbody>
                {(groupesCampagnes ?? [{ cle: '', nom: '', lignes: campagnesTriees } as Groupe<LigneBuying>]).map((g) => (
                  <Fragment key={g.cle}>
                    {groupesCampagnes && <LigneSomme titre={g.nom} detail={`${g.lignes.length} campagne${g.lignes.length > 1 ? 's' : ''}`} sacs={g.lignes.map(sacCampagne)} cols={cols} decision={decision} href={lienGroupe(g.cle)} plie={plies.includes(g.cle)} classe={`ligne-groupe${g.ton ? ' attention' : ''}`} />}
                    {!(groupesCampagnes && plies.includes(g.cle)) &&
                      g.lignes.map((l) => (
                        <Fragment key={l.id + (l.plan?.id ?? '')}>
                          <LigneCampagne l={l} coche={l.meta ? { on: campagnesCochees.includes(l.meta.id), href: lienCampagne(l.meta.id) } : null} ouvrir={l.meta ? adresse({ niveau: 'adsets', sel: [l.meta.id], selas: [], selad: [] }) : undefined} decision={decision} cols={cols} plus={l.meta ? (plusDe?.get(l.meta.id) ?? null) : null} avant={l.meta ? sacAvant(l.meta.id, l.meta.compte.devise) : undefined} pourquoi={l.meta && avantPeriode ? lienPourquoi(l.meta.id) : undefined} repere={l.meta ? (type) => reperes.de(l.meta!.id, type) : undefined} />
                          {l.meta && <Segments segments={segmentsDe(l.meta.id)} devise={l.meta.compte.devise} decision={decision} cols={cols} />}
                        </Fragment>
                      ))}
                  </Fragment>
                ))}
                {groupesCampagnes ? (
                  <LigneSomme titre="Total" detail={`${affichees.length} campagne${affichees.length > 1 ? 's' : ''}`} sacs={affichees.map(sacCampagne)} cols={cols} decision={decision} classe="total-groupe" />
                ) : (
                  <LigneTotal lignes={affichees} decision={decision} cols={cols} plusDe={plusDe} />
                )}
              </tbody>
            </table>
          </div>
        )}
        {avantPeriode && (niveau ? lignesNiveau.length > 0 : affichees.length > 0) && (
          <p className="petit buying-pied">La comparaison se choisit dans la période : « Comparer à la période d’avant ». Rouge : ça se dégrade. Vert : ça s’améliore. Gris : la dépense et les impressions, qui ne sont ni bonnes ni mauvaises. « Pourquoi ? » ouvre l’explication du coût.</p>
        )}
        {grp && (niveau ? lignesNiveau.length > 0 : affichees.length > 0) && (
          <p className="petit buying-pied">Un clic sur un groupe le replie. Les résultats ne s’additionnent pas quand les lignes du groupe n’ont pas le même résultat (prospects, ThruPlays, conversations). Le regroupement se combine avec la répartition et avec les colonnes choisies.</p>
        )}
      </section>
      {decision && (
        <div className="bloc badges-legende">
          {(Object.keys(BADGES_SEGMENT) as BadgeSegment[]).map((b) => (
            <div key={b}>
              <span className={`creatif-badge ${BADGES_SEGMENT[b].ton}`}>{BADGES_SEGMENT[b].nom}</span>
              <span className="petit">{BADGES_SEGMENT[b].regle}</span>
            </div>
          ))}
          <div>
            <b>Rubis ne change rien chez Meta</b>
            <span className="petit">Le badge est un conseil. Un segment dans la moyenne n’a pas de badge. Toi seul pousses ou exclus un segment.</span>
          </div>
        </div>
      )}
      {rep && repartition && repartition.segments.size === 0 && parents.length > 0 && <Remarque>Pas encore de chiffres pour « {rep.nom} » ici : Rubis lit le passé de cette répartition petit à petit, elle se remplit à chaque lecture de Meta.</Remarque>}
      {repChoisie && !rep && <Remarque>« {repChoisie.nom} » n’est pas encore lu à ce niveau : {repChoisie.cle === 'heure' ? 'les heures se voient dans l’onglet Campagnes' : 'cette répartition se voit dans les onglets Campagnes et Ad sets'}.</Remarque>}
      {comparer && !avantPeriode && <Remarque>Pour comparer, choisis une période (7 derniers jours, ce mois-ci…) : « depuis le début » n’a pas de période d’avant.</Remarque>}
      {(grp === 'client' || grp === 'bc') && <Remarque>Client et Bon de commande n’existent que dans Rubis : Meta ne connaît pas tes clients.</Remarque>}
      {sommesEnPanne && <Remarque>Les colonnes Vidéo et Interactions n’ont pas pu être lues : elles restent vides. Recharge la page.</Remarque>}
      {rep && plusDe && <Remarque>Les colonnes Vidéo et Interactions restent vides sur les lignes d’une répartition : Rubis ne les lit pas encore segment par segment.</Remarque>}
      {rep && (rep.cle === 'wilaya' || rep.cle === 'heure') && <Remarque>Par wilaya et par heure, Meta ne donne pas les résultats faits sur le site : ces lignes montrent la dépense, les impressions, les clics et les résultats faits dans Meta.</Remarque>}
      {rep && rep.cle !== 'jour' && (!periode.depuis || periode.depuis < treizeMois) && <Remarque>Meta ne garde que 13 mois de répartitions : pour une campagne plus ancienne, leur somme est sous son total.</Remarque>}
      <Remarque>Interrupteur : pause ou reprise chez Meta, après confirmation ; le budget reste réservé dans le planning. Arrêter : la campagne passe « Terminée » dans le planning et ce qu’elle n’a pas dépensé revient au reste à répartir.</Remarque>
      {periode.depuis && <Remarque>Sur une période, la couverture et la répétition ne se calculent pas (Meta ne les additionne pas jour après jour) : choisis « Depuis le début » pour les voir.</Remarque>}
    </>
  )
}
