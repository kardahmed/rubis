import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import { VignettePub } from '@/components/VignettePub'
import { Icone, classeBouton } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { dateFr, jourDe } from '@/lib/calculs'
import { calculer, direIndicateur, type ColonneTableau } from '@/lib/colonnes'
import type { ChiffresPeriode, LigneBuying, LigneNiveau } from '@/lib/donnees-buying'
import { plusVide, type Plus } from '@/lib/donnees-colonnes'
import { nombre, usd } from '@/lib/format'
import { formatVisuel } from '@/lib/format-visuel'
import { coutParResultat, decimal, diffusionMeta, enDollarsSiPossible, objectifMeta, resultatMeta } from '@/lib/meta-libelles'
import { BADGES_SEGMENT, type Segment } from '@/lib/repartitions'
import { NOTES, direCout, noter, type Repere } from '@/lib/reperes'
import { PoigneeColonne } from '@/components/LargeurColonnes'
import { colonneFixe, colonneReglable, largeurDepart, largeurTotale, type LargeurColonne, type Largeurs } from '@/lib/largeurs'

// Media buying : les trois tableaux (campagnes, ad sets, pubs), dessinés à partir des colonnes choisies
// (ligne 2, maquettes validées le 15/12/2026). Le préréglage « Performance » donne le tableau d'avant, à l'identique.

const TONS: Record<LigneBuying['statut'], [string, string]> = {
  brouillon: ['Brouillon', '#c98a12'],
  active: ['Active', 'var(--vert)'],
  pause: ['En pause', '#c7c7cf'],
  terminee: ['Terminée', 'var(--gris)'],
}
const VIDE = <span className="sous">—</span>

export function gestionnaire(compte: string, campagne?: string) {
  const p = new URLSearchParams({ act: compte })
  if (campagne) p.set('selected_campaign_ids', campagne)
  return `https://adsmanager.facebook.com/adsmanager/manage/campaigns?${p.toString()}`
}

// ---------- Les chiffres d'une ligne ----------

// Les nombres d'une ligne (campagne, ad set, pub, segment ou total) : de quoi remplir n'importe quelle colonne de chiffres.
export type Sac = { devise: string; depense: number; dollars: number | null; impressions: number; couverture: number | null; clics: number; clics_lien: number; resultats: number | null; resultat_type: string; plus: Plus | null }
export const sacDe = (c: ChiffresPeriode | null, devise: string, plus: Plus | null): Sac | null => (c ? { devise, depense: c.depense, dollars: c.dollars, impressions: c.impressions, couverture: c.couverture, clics: c.clics, clics_lien: c.clics_lien, resultats: c.resultats, resultat_type: c.resultat_type, plus } : null)

// La valeur d'un indicateur pour une formule. La dépense se compte en dollars ; vide quand elle ne se convertit pas.
export function valeurMesure(s: Sac, m: string): number | null {
  if (m === 'depense') return s.devise === 'USD' ? s.depense : s.dollars
  if (m === 'impressions') return s.impressions
  if (m === 'couverture') return s.couverture
  if (m === 'resultats') return s.resultats
  if (m === 'clics') return s.clics
  if (m === 'clics_lien') return s.clics_lien
  return s.plus ? (s.plus[m as keyof Plus] ?? null) : null
}

const DE_PLUS = new Set(['lectures', 'vues_3s', 'cout_vue_3s', 'thruplays', 'cout_thruplay', 'p25', 'p50', 'p75', 'p95', 'p100', 'accroche', 'tenue', 'reactions', 'commentaires', 'partages', 'enregistrements', 'conversations', 'cout_conversation', 'appels', 'appels_20s', 'appels_60s', 'cout_appel_60s', 'interactions_publication', 'jaime_page', 'nouveaux_contacts', 'vues_destination', 'prospects', 'achats', 'inscriptions'])
const CHIFFRES = new Set(['cout_resultat', 'resultats', 'depense', 'impressions', 'cpm', 'couverture', 'repetition', 'cout_1000_personnes', 'ctr', 'clics_lien', 'clics', 'ctr_lien', 'cpc_lien', 'cpc_tous', ...DE_PLUS])

// Une colonne de chiffres, pour n'importe quelle ligne. « undefined » : la colonne n'est pas une colonne de chiffres.
// « segment » : la ligne d'une répartition (plus légère, avec sa part de la dépense).
function mesure(col: ColonneTableau, s: Sac | null, o: { segment?: boolean; part?: number } = {}): ReactNode | undefined {
  if (col.indicateur) {
    if (!s) return VIDE
    const v = calculer(col.indicateur.formule, (m) => valeurMesure(s, m))
    return v === null ? VIDE : direIndicateur(v, col.indicateur.format)
  }
  if (!CHIFFRES.has(col.cle)) return undefined
  if (!s) return VIDE
  const par = (n: number, fin = false) => (n > 0 && s.depense > 0 ? enDollarsSiPossible(s.depense / n, s.devise, s.dollars === null ? null : s.dollars / n, fin).dit : VIDE)
  const taux = (a: number, b: number) => (b > 0 ? `${decimal((a / b) * 100)} %` : VIDE)
  const compte = (n: number | undefined) => (n ? nombre(n) : VIDE)
  const p = s.plus
  switch (col.cle) {
    case 'cout_resultat': {
      const c = coutParResultat(s.depense, s.dollars, s.resultats, s.resultat_type, s.devise)
      if (!c) return VIDE
      if (o.segment) return <span className="fort">{c.dit}</span>
      return (
        <div className="deux-lignes">
          <span className="fort">{c.dit}</span>
          {c.dessous && <span className="petit">{c.dessous}</span>}
        </div>
      )
    }
    case 'resultats':
      if (s.resultats === null) return VIDE
      if (o.segment) return nombre(s.resultats)
      return (
        <div className="deux-lignes">
          <span className="fort">{nombre(s.resultats)}</span>
          <span className="petit">{resultatMeta(s.resultat_type)}</span>
        </div>
      )
    case 'depense': {
      if (!(s.depense > 0)) return VIDE
      const d = enDollarsSiPossible(s.depense, s.devise, s.dollars)
      if (o.segment)
        return (
          <div className="deux-lignes">
            <span>{d.dit}</span>
            <span className="petit">{Math.round((o.part ?? 0) * 100)} % de la dépense</span>
          </div>
        )
      return (
        <div className="deux-lignes">
          <span className="fort">{d.dit}</span>
          {d.dessous && <span className="petit">{d.dessous}</span>}
        </div>
      )
    }
    case 'impressions':
      return compte(s.impressions)
    case 'cpm':
      return s.impressions ? enDollarsSiPossible((s.depense / s.impressions) * 1000, s.devise, s.dollars === null ? null : (s.dollars / s.impressions) * 1000).dit : VIDE
    case 'couverture':
      return s.couverture ? nombre(s.couverture) : VIDE
    case 'repetition':
      return s.couverture ? decimal(s.impressions / s.couverture) : VIDE
    case 'cout_1000_personnes':
      return s.couverture ? enDollarsSiPossible((s.depense / s.couverture) * 1000, s.devise, s.dollars === null ? null : (s.dollars / s.couverture) * 1000).dit : VIDE
    case 'ctr':
      return s.impressions ? `${decimal((s.clics / s.impressions) * 100)} %` : VIDE
    case 'clics_lien':
      return compte(s.clics_lien)
    case 'clics':
      return compte(s.clics)
    case 'ctr_lien':
      return taux(s.clics_lien, s.impressions)
    case 'cpc_lien':
      return par(s.clics_lien, true)
    case 'cpc_tous':
      return par(s.clics, true)
    case 'cout_vue_3s':
      return p ? par(p.vues_3s, true) : VIDE
    case 'cout_thruplay':
      return p ? par(p.thruplays, true) : VIDE
    case 'cout_conversation':
      return p ? par(p.conversations, true) : VIDE
    case 'cout_appel_60s':
      return p ? par(p.appels_60s, true) : VIDE
    case 'accroche':
      return p ? taux(p.vues_3s, s.impressions) : VIDE
    case 'tenue':
      return p ? taux(p.thruplays, p.vues_3s) : VIDE
    default:
      return p ? compte(p[col.cle as keyof Plus]) : VIDE
  }
}

// ---------- Comparer à la période d'avant (ligne 5, maquette validée le 15/12/2026) ----------

// Le nombre derrière une colonne de chiffres, pour dire de combien il a bougé. « enDollars » : les deux périodes se comptent
// dans la même monnaie (en dollars quand les deux se convertissent, sinon dans la devise du compte).
function valeurColonne(col: ColonneTableau, s: Sac, enDollars: boolean): number | null {
  if (col.indicateur) return calculer(col.indicateur.formule, (m) => valeurMesure(s, m))
  const argent = s.devise === 'USD' || !enDollars ? s.depense : (s.dollars ?? 0)
  const div = (a: number, b: number) => (b > 0 ? a / b : null)
  const p = s.plus
  switch (col.cle) {
    case 'cout_resultat':
      return s.resultats ? div(argent, s.resultats) : null
    case 'resultats':
      return s.resultats
    case 'depense':
      return argent
    case 'impressions':
      return s.impressions
    case 'cpm':
      return div(argent * 1000, s.impressions)
    case 'cout_1000_personnes':
      return s.couverture ? div(argent * 1000, s.couverture) : null
    case 'ctr':
      return div(s.clics, s.impressions)
    case 'clics_lien':
      return s.clics_lien
    case 'clics':
      return s.clics
    case 'ctr_lien':
      return div(s.clics_lien, s.impressions)
    case 'cpc_lien':
      return div(argent, s.clics_lien)
    case 'cpc_tous':
      return div(argent, s.clics)
    case 'cout_vue_3s':
      return p ? div(argent, p.vues_3s) : null
    case 'cout_thruplay':
      return p ? div(argent, p.thruplays) : null
    case 'cout_conversation':
      return p ? div(argent, p.conversations) : null
    case 'cout_appel_60s':
      return p ? div(argent, p.appels_60s) : null
    case 'accroche':
      return p ? div(p.vues_3s, s.impressions) : null
    case 'tenue':
      return p ? div(p.thruplays, p.vues_3s) : null
    default:
      return p && DE_PLUS.has(col.cle) ? p[col.cle as keyof Plus] : null
  }
}
// Un coût qui monte se dégrade ; un résultat qui monte s'améliore ; la dépense et les impressions ne sont ni bonnes ni mauvaises.
const COUTS = new Set(['cout_resultat', 'cpm', 'cout_1000_personnes', 'cpc_lien', 'cpc_tous', 'cout_vue_3s', 'cout_thruplay', 'cout_conversation', 'cout_appel_60s'])
const NEUTRES = new Set(['depense', 'impressions'])
// Le chiffre, et dessous son écart avec la période d'avant. « pourquoi » : l'adresse de l'explication, sous un coût qui a bougé.
// « note » : la note du coût d'après mes repères maison (ligne 7), posée sous le chiffre.
function comparee(col: ColonneTableau, contenu: ReactNode, s: Sac | null, avant: Sac | null | undefined, pourquoi?: string, note?: ReactNode): ReactNode {
  const seul = note ? (
    <div className="avec-ecart">
      {contenu}
      {note}
    </div>
  ) : (
    contenu
  )
  if (!s || !avant) return seul
  const enDollars = s.dollars !== null && avant.dollars !== null
  const v = valeurColonne(col, s, enDollars)
  const a = valeurColonne(col, avant, enDollars)
  if (v === null || a === null || !(a > 0)) return seul
  const pct = Math.round(((v - a) / a) * 100)
  const plat = Math.abs(pct) < 3
  const sens = col.indicateur || NEUTRES.has(col.cle) ? 'neutre' : COUTS.has(col.cle) ? 'cout' : 'gain'
  const ton = plat || sens === 'neutre' ? 'neutre' : (sens === 'cout' ? pct > 0 : pct < 0) ? 'mauvais' : 'bon'
  return (
    <div className="avec-ecart">
      {contenu}
      {note}
      <span className={`ecart ${ton}`}>{plat ? '= stable' : `${pct > 0 ? '▲' : '▼'} ${nombre(Math.abs(pct))} %`}</span>
      {pourquoi && col.cle === 'cout_resultat' && !plat && (
        <Link href={pourquoi} className="ecart-pourquoi">
          Pourquoi ?
        </Link>
      )}
    </div>
  )
}

// La note d'un coût par résultat, d'après mes repères maison (ligne 7, maquette validée le 15/12/2026) : Bon, Normal ou Cher.
// Sans repère (moins de 5 campagnes passées pour cet objectif et ce pays), ou sans dépense en dollars : pas de note.
function note(col: ColonneTableau, s: Sac | null, repere: Repere | undefined): ReactNode {
  if (col.cle !== 'cout_resultat' || !s || !repere || repere.bon === null || repere.cher === null || !s.resultats) return null
  const dollars = s.devise === 'USD' ? s.depense : s.dollars
  const n = dollars === null ? null : noter((dollars / s.resultats) * (repere.mille ? 1000 : 1), repere)
  if (!n) return null
  return (
    <span className={`creatif-badge note-cout ${NOTES[n][0]}`} title={`Repère maison : ${direCout(repere.bon).replace(' $', '')} à ${direCout(repere.cher)} ${repere.unite}, sur ${repere.n} campagnes, ${repere.pays}`}>
      {NOTES[n][1]}
    </span>
  )
}

// La cellule d'une colonne : alignée à droite pour un chiffre, sur une seule ligne pour une date. Une case sans rien reste nue.
function Cellule({ col, fort = false, children }: { col: ColonneTableau; fort?: boolean; children: ReactNode }) {
  if (children === null || children === undefined || children === false) return <td />
  return (
    <td className={col.droite ? `num${fort ? ' fort' : ''}` : undefined} style={col.cle === 'fin' || col.cle === 'debut' ? { whiteSpace: 'nowrap' } : undefined}>
      {children}
    </td>
  )
}

export function Case({ on, href }: { on: boolean; href: string }) {
  return (
    <Link href={href} scroll={false} className={`buying-case${on ? ' on' : ''}`} role="checkbox" aria-checked={on} aria-label={on ? 'Décocher' : 'Cocher'}>
      {on && <Icone nom="coche" taille={12} />}
    </Link>
  )
}

// Le tri d'une colonne (16/12/2026, demandé par Ahmad : « les flèches pour classer par descente ou augmentation », comme dans Meta).
// Un clic : du plus grand au plus petit. Un deuxième : du plus petit au plus grand. Un troisième : retour à l'ordre de Rubis.
export type Tri = { cle: string; sens: 'asc' | 'desc'; lien: (cle: string) => string }
// Se trient : les colonnes de chiffres, mes indicateurs, la diffusion et les dates de début et de fin. Le budget ne se trie pas (comme dans Meta).
export const estTriable = (col: ColonneTableau) => Boolean(col.indicateur) || CHIFFRES.has(col.cle) || col.cle === 'diffusion' || col.cle === 'debut' || col.cle === 'fin'
// Le nombre derrière une colonne de chiffres, en dollars quand la ligne se convertit. Vide : la ligne se range en bas, dans les deux sens.
// Ce que l'écran montre « — » est vide aussi : zéro dépense, zéro impression, un coût sans dépense. Un taux à 0 % et « 0 résultat » restent des chiffres.
const ZERO_EST_UN_CHIFFRE = new Set(['resultats', 'ctr', 'ctr_lien', 'accroche', 'tenue'])
export function valeurTri(col: ColonneTableau, s: Sac | null): number | null {
  if (!s) return null
  if (col.cle === 'couverture') return s.couverture || null
  if (col.cle === 'repetition') return s.couverture ? s.impressions / s.couverture : null
  const v = valeurColonne(col, s, true)
  if (v === null || !Number.isFinite(v)) return null
  return v === 0 && !col.indicateur && !ZERO_EST_UN_CHIFFRE.has(col.cle) ? null : v
}

function Fleches({ sens }: { sens: 'asc' | 'desc' | null }) {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      {sens === 'asc' ? <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" /> : sens === 'desc' ? <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" /> : <path d="M8 19V5M4 9l4-4 4 4M16 5v14M12 15l4 4 4-4" />}
    </svg>
  )
}
// Le titre d'une colonne qui se trie : son nom, et la flèche qui dit le sens en cours.
export function TitreTri({ cle, nom, tri, texte = false }: { cle: string; nom: string; tri?: Tri; texte?: boolean }) {
  if (!tri) return <>{nom}</>
  const actif = tri.cle === cle
  const grand = texte ? 'de Z à A' : 'du plus grand au plus petit'
  const petit = texte ? 'de A à Z' : 'du plus petit au plus grand'
  const premier = texte ? petit : grand
  const second = texte ? grand : petit
  const enCours = actif ? (tri.sens === 'desc' ? grand : petit) : ''
  const suivant = !actif ? `Classer ${premier}` : enCours === premier ? `Classé ${premier}. Cliquer : ${second}` : `Classé ${second}. Cliquer : revenir à l’ordre de Rubis`
  return (
    <Link href={tri.lien(cle)} scroll={false} className={`tri${actif ? ' actif' : ''}`} title={suivant}>
      <span>{nom}</span>
      <Fleches sens={actif ? tri.sens : null} />
    </Link>
  )
}
export function EnTetes({ cols, tri }: { cols: ColonneTableau[]; tri?: Tri }) {
  return (
    <>
      {cols.map((c) => (
        <th key={c.cle} scope="col" className={c.droite ? 'num' : undefined} aria-sort={tri && tri.cle === c.cle ? (tri.sens === 'asc' ? 'ascending' : 'descending') : undefined}>
          {estTriable(c) ? <TitreTri cle={c.cle} nom={c.nom} tri={tri} /> : c.nom}
          <PoigneeColonne cle={c.cle} nom={c.nom} plateforme="meta" />
        </th>
      ))}
    </>
  )
}
// La largeur de chaque colonne (maquette validée le 26/12/2026) : la mienne, glissée au bord du titre, sinon celle de départ.
// Le tableau fait la somme de ses colonnes : il défile de côté plutôt que d'écraser les chiffres. « nom » : Campagne, Ad set
// ou Ad, la même largeur sur les trois onglets.
export function planColonnes(o: { largeurs: Largeurs; coche: boolean; nom: string; departNom: number; creatif?: boolean; decision: boolean; cols: ColonneTableau[]; tri?: (c: ColonneTableau) => boolean }): LargeurColonne[] {
  return [
    ...(o.coche ? [colonneFixe('coche', 'Cocher', 44)] : []),
    colonneFixe('allume', 'Allumée', 60),
    colonneReglable(o.largeurs, 'nom', o.nom, o.departNom),
    ...(o.creatif ? [colonneReglable(o.largeurs, 'creatif', 'Créatif', largeurDepart('creatif', 'Créatif'))] : []),
    ...(o.decision ? [colonneReglable(o.largeurs, 'decision', 'Décision', largeurDepart('decision', 'Décision'))] : []),
    ...o.cols.map((c) => colonneReglable(o.largeurs, c.cle, c.nom, largeurDepart(c.cle, c.nom, { droite: c.droite, indicateur: Boolean(c.indicateur), tri: o.tri ? o.tri(c) : false }))),
  ]
}
export function ColGroupe({ plan }: { plan: LargeurColonne[] }) {
  return (
    <colgroup>
      {plan.map((c) => (
        <col key={c.cle} data-cle={c.cle} style={{ width: c.largeur }} />
      ))}
    </colgroup>
  )
}

// Ce que Rubis sait d'une campagne et que Meta ne connaît pas : le client, le bon de commande.
function rubis(cle: string, l: LigneBuying | undefined): ReactNode | undefined {
  if (cle !== 'client' && cle !== 'bc' && cle !== 'objectif' && cle !== 'compte') return undefined
  if (!l) return VIDE
  if (cle === 'client') return l.plan ? l.plan.client_nom : l.rattache ? l.rattache.client_nom : l.interne ? 'Interne' : VIDE
  if (cle === 'bc') return l.plan ? nomBudget(l.plan.budget) : VIDE
  if (cle === 'objectif') return l.meta ? objectifMeta(l.meta.objectif) : (l.plan?.objectif ?? VIDE)
  return l.meta ? l.meta.compte.nom || l.meta.compte.id : VIDE
}

// ---------- Une campagne ----------

export function LigneCampagne({ l, coche, decision, cols, plus, avant, pourquoi, repere, ouvrir }: { l: LigneBuying; coche: { on: boolean; href: string } | null; decision: boolean; cols: ColonneTableau[]; plus: Plus | null; avant?: Sac | null; pourquoi?: string; repere?: (resultatType: string) => Repere | undefined; ouvrir?: string }) {
  const p = l.plan
  const m = l.meta
  const devise = m?.compte.devise ?? 'USD'
  const c = l.chiffres
  const nom = m?.nom || p?.nom || 'Campagne sans nom'
  const editeur = p ? `/clients/${p.budget.client_id}/budgets/${p.budget.id}/editeur?campagne=${p.id}` : null
  const basculer = p && p.meta_publiee_le && p.etat !== 'terminee' ? `/plan/actions?id=${p.id}` : null
  const on = l.statut === 'active'
  const budget = l.budgetMeta?.jour ? { n: l.budgetMeta.jour, sous: 'Quotidien' } : l.budgetMeta?.total ? { n: l.budgetMeta.total, sous: 'Au total' } : p ? { n: p.budget_usd, sous: 'Au total, prévu' } : null
  const budgetDit = budget ? (l.budgetMeta && (l.budgetMeta.jour || l.budgetMeta.total) ? enDollarsSiPossible(budget.n, devise, null).dit : usd(budget.n)) : null
  const sac = sacDe(c, devise, plus)
  const rond = (
    <span className={`allume-meta${on ? ' on' : ''}${basculer ? '' : ' inactif'}`} role="switch" aria-checked={on} aria-label={on ? 'Allumée : mettre en pause' : 'En pause : allumer'}>
      <span />
    </span>
  )
  const cellule = (col: ColonneTableau): ReactNode => {
    const chiffre = mesure(col, sac)
    if (chiffre !== undefined) return comparee(col, chiffre, sac, avant, pourquoi, note(col, sac, repere?.(sac?.resultat_type ?? '')))
    const deRubis = rubis(col.cle, l)
    if (deRubis !== undefined) return deRubis
    switch (col.cle) {
      case 'diffusion':
        return (
          <span className="diffusion">
            <span className="point" style={{ background: TONS[l.statut][1] }} />
            {TONS[l.statut][0]}
          </span>
        )
      case 'budget':
        return budgetDit ? (
          <div className="deux-lignes">
            <span className="fort">{budgetDit}</span>
            <span className="petit">{budget!.sous}</span>
          </div>
        ) : (
          VIDE
        )
      case 'debut':
        return m?.debut ? dateFr(jourDe(m.debut)) : p?.debut ? dateFr(p.debut) : VIDE
      case 'fin':
        return m?.fin ? dateFr(jourDe(m.fin)) : p?.etat === 'terminee' && p.arretee_le ? dateFr(p.arretee_le) : 'Continue'
      case 'objectif_calcule':
        return p && p.objectif_calcule > 0 ? (
          <div className="deux-lignes">
            <span className="fort">{nombre(p.objectif_calcule)}</span>
          </div>
        ) : (
          VIDE
        )
      case 'ecart':
        return p && c && c.resultats !== null && p.objectif_calcule > 0 ? (
          <span className="fort" style={{ color: c.resultats >= p.objectif_calcule ? 'var(--vert)' : 'inherit' }}>
            {c.resultats - p.objectif_calcule >= 0 ? '+' : ''}
            {nombre(c.resultats - p.objectif_calcule)}
          </span>
        ) : (
          VIDE
        )
      default:
        return VIDE
    }
  }
  return (
    <tr className={l.statut === 'brouillon' ? 'ligne-brouillon' : l.statut === 'terminee' ? 'ligne-suivie' : !p && m && !l.interne && !l.rattache ? 'ligne-libre' : undefined}>
      <td>{coche && <Case {...coche} />}</td>
      <td>{basculer ? <Link href={basculer} title={on ? 'Mettre en pause chez Meta' : 'Allumer chez Meta'}>{rond}</Link> : <span title={p ? 'Pas encore publiée' : 'Attribue-la pour la piloter d’ici'}>{rond}</span>}</td>
      <td>
        <div className="deux-lignes" style={{ gap: 4 }}>
          {m ? (
            <Link href={ouvrir ?? `/campagnes/meta/${m.id}`} className="fort" style={{ color: 'inherit', overflowWrap: 'anywhere' }} scroll={false}>
              {nom}
            </Link>
          ) : (
            <span className="fort" style={{ overflowWrap: 'anywhere' }}>{nom}</span>
          )}
          <span className="petit">
            {!p && m && !l.interne && !l.rattache && <span className="buying-libre">Non attribuée</span>}
            {l.interne && <span className="buying-interne">Interne</span>}
            {p ? `${p.client_nom} · ${nomBudget(p.budget)}` : l.rattache ? `${l.rattache.client_nom} · Sans bon de commande` : l.interne ? 'Campagne à moi, jamais facturée' : 'Créée chez Meta'}
            {m ? ` · ${objectifMeta(m.objectif)}` : ''}
          </span>
          <span className="ligne" style={{ gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
            {l.statut === 'brouillon' && p && (
              <>
                <Link href={`/campagnes/envoyer/${p.id}`} className={classeBouton('principal')}>
                  <Icone nom="envoi" />
                  Publier
                </Link>
                {editeur && (
                  <Link href={editeur} className="lien petit">
                    Modifier
                  </Link>
                )}
              </>
            )}
            {!p && m && !l.interne && !l.rattache && (
              <Link href={`/media-buying/attribuer?meta=${m.id}`} className={classeBouton('principal')}>
                <Icone nom="clients" />
                Attribuer
              </Link>
            )}
            {(l.interne || l.rattache) && m && (
              <Link href={`/media-buying/attribuer?meta=${m.id}`} className="lien petit">
                Changer l’attribution
              </Link>
            )}
            {p && l.statut !== 'brouillon' && l.statut !== 'terminee' && (
              <>
                {editeur && (
                  <Link href={editeur} className="lien petit">
                    Modifier
                  </Link>
                )}
                <Link href={`/plan/actions?id=${p.id}`} className="lien petit">
                  Arrêter
                </Link>
              </>
            )}
            {p && l.statut === 'terminee' && (
              <Link href={`/plan/relancer-terminee?id=${p.id}`} className="lien petit">
                Relancer depuis le planning
              </Link>
            )}
            {m && (
              <a href={gestionnaire(m.compte.id, m.id)} target="_blank" rel="noreferrer" className="lien petit" style={{ color: 'var(--gris)' }}>
                Ouvrir dans Meta
              </a>
            )}
          </span>
        </div>
      </td>
      {decision && <td />}
      {cols.map((col) => (
        <Cellule key={col.cle} col={col}>
          {cellule(col)}
        </Cellule>
      ))}
    </tr>
  )
}

// Le total des campagnes affichées, en dollars quand toutes les lignes ont leur conversion.
// Ce qui ne s'additionne pas reste vide : les résultats (objectifs différents), la couverture, la répétition et le coût pour 1 000 personnes.
export function LigneTotal({ lignes, decision, cols, plusDe }: { lignes: LigneBuying[]; decision: boolean; cols: ColonneTableau[]; plusDe: Map<string, Plus> | null }) {
  const avec = lignes.filter((l) => l.chiffres)
  const enDollarsPartout = avec.every((l) => l.chiffres!.dollars !== null || l.chiffres!.depense === 0)
  const somme = (lire: (c: ChiffresPeriode) => number) => avec.reduce((s, l) => s + lire(l.chiffres!), 0)
  const dollars = somme((c) => c.dollars ?? 0)
  let plus: Plus | null = null
  if (plusDe) {
    plus = plusVide()
    for (const l of lignes) {
      const x = l.meta ? plusDe.get(l.meta.id) : undefined
      if (x) for (const k of Object.keys(plus) as (keyof Plus)[]) plus[k] += x[k]
    }
  }
  const sac: Sac = { devise: 'USD', depense: dollars, dollars: enDollarsPartout ? dollars : null, impressions: somme((c) => c.impressions), couverture: null, clics: somme((c) => c.clics), clics_lien: somme((c) => c.clics_lien), resultats: null, resultat_type: '', plus }
  const ARGENT = new Set(['cpm', 'cpc_lien', 'cpc_tous', 'cout_vue_3s', 'cout_thruplay', 'cout_conversation', 'cout_appel_60s'])
  const cellule = (col: ColonneTableau): ReactNode => {
    if (col.indicateur) return mesure(col, enDollarsPartout ? sac : { ...sac, devise: '' })
    switch (col.cle) {
      case 'cout_resultat':
        return <span className="petit">Objectifs différents</span>
      case 'resultats':
      case 'couverture':
      case 'repetition':
      case 'cout_1000_personnes':
        return null
      case 'depense':
        return enDollarsPartout ? usd(dollars) : VIDE
      case 'cpm':
        return enDollarsPartout && sac.impressions ? usd((dollars / sac.impressions) * 1000) : VIDE
      case 'impressions':
        return nombre(sac.impressions)
      case 'clics_lien':
        return nombre(sac.clics_lien)
      default:
        if (ARGENT.has(col.cle) && !enDollarsPartout) return VIDE
        return mesure(col, sac) ?? null
    }
  }
  return (
    <tr className="total">
      <td />
      <td />
      <td className="fort">
        Résultats de {lignes.length} campagne{lignes.length > 1 ? 's' : ''}
      </td>
      {decision && <td />}
      {cols.map((col) => (
        <Cellule key={col.cle} col={col} fort={col.cle === 'depense'}>
          {cellule(col)}
        </Cellule>
      ))}
    </tr>
  )
}

// ---------- Regroupement (ligne 3, maquette validée le 15/12/2026) ----------

// Les lignes rangées par client, bon de commande, objectif, diffusion ou compte pub. « ton » : le groupe « Non attribuées » se voit.
export type Groupe<T> = { cle: string; nom: string; ton?: 'attention'; lignes: T[] }

// La somme de plusieurs lignes, en dollars. Les résultats ne s'additionnent que si toutes les lignes ont le même résultat
// (des prospects avec des prospects) ; la couverture ne s'additionne jamais.
function sommer(sacs: (Sac | null)[]): { sac: Sac; enDollarsPartout: boolean } {
  const avec = sacs.filter((s): s is Sac => !!s)
  const enDollarsPartout = avec.every((s) => s.dollars !== null || s.depense === 0)
  const dollars = avec.reduce((n, s) => n + (s.dollars ?? 0), 0)
  const types = new Set(avec.filter((s) => s.resultats !== null).map((s) => s.resultat_type))
  let plus: Plus | null = null
  for (const s of avec) {
    if (!s.plus) continue
    plus ??= plusVide()
    for (const k of Object.keys(plus) as (keyof Plus)[]) plus[k] += s.plus[k]
  }
  const somme = (lire: (s: Sac) => number) => avec.reduce((n, s) => n + lire(s), 0)
  return {
    enDollarsPartout,
    sac: { devise: 'USD', depense: dollars, dollars: enDollarsPartout ? dollars : null, impressions: somme((s) => s.impressions), couverture: null, clics: somme((s) => s.clics), clics_lien: somme((s) => s.clics_lien), resultats: types.size === 1 ? somme((s) => s.resultats ?? 0) : null, resultat_type: types.size === 1 ? [...types][0] : '', plus },
  }
}

const D_ARGENT = new Set(['depense', 'cpm', 'cpc_lien', 'cpc_tous', 'cout_vue_3s', 'cout_thruplay', 'cout_conversation', 'cout_appel_60s', 'cout_resultat'])
// La ligne d'un groupe, ou le total d'un tableau regroupé : ce qui s'additionne, et rien dans les autres cases.
// « href » : un clic sur le groupe le replie ou le déplie.
export function LigneSomme({ titre, detail, sacs, cols, decision, creatif = false, href, plie = false, classe }: { titre: string; detail: string; sacs: (Sac | null)[]; cols: ColonneTableau[]; decision: boolean; creatif?: boolean; href?: string; plie?: boolean; classe: string }) {
  const { sac, enDollarsPartout } = sommer(sacs)
  const cellule = (col: ColonneTableau): ReactNode => {
    if (col.indicateur) return mesure(col, enDollarsPartout ? sac : { ...sac, devise: '' })
    if (col.cle === 'couverture' || col.cle === 'repetition' || col.cle === 'cout_1000_personnes') return null
    if ((col.cle === 'resultats' || col.cle === 'cout_resultat') && sac.resultats === null) return null
    if (D_ARGENT.has(col.cle) && !enDollarsPartout) return VIDE
    return mesure(col, sac) ?? null
  }
  const nom = (
    <>
      <b>{titre}</b>
      <span className="petit">{detail}</span>
    </>
  )
  return (
    <tr className={classe}>
      <td colSpan={3}>
        {href ? (
          <Link href={href} scroll={false} className="groupe-titre" aria-expanded={!plie}>
            <span className="groupe-fleche" aria-hidden="true">
              {plie ? '▸' : '▾'}
            </span>
            {nom}
          </Link>
        ) : (
          <span className="groupe-titre">{nom}</span>
        )}
      </td>
      {creatif && <td />}
      {decision && <td />}
      {cols.map((col) => (
        <Cellule key={col.cle} col={col} fort={col.cle === 'depense' || col.cle === 'impressions' || col.cle === 'cpm'}>
          {cellule(col)}
        </Cellule>
      ))}
    </tr>
  )
}

// ---------- Les ad sets ou les pubs ----------

// Les mêmes colonnes que les campagnes (sans celles qui ne vivent que sur la campagne du plan).
// « coche » : ce qui est coché à ce niveau, et l'adresse qui coche ou décoche une ligne. Onglet Ads : la vignette du créatif en plus.
// « groupes » : les lignes rangées par groupe (regroupement), avec ceux qui sont repliés et l'adresse qui replie ou déplie.
export function TableNiveau({ lignes, niveau, coche, segmentsDe, decision, cols, plusDe, campagneDe, groupes, avantDe, pourquoi, repereDe, tri, pilote, largeurs }: { largeurs: Largeurs; tri?: Tri; pilote?: (l: LigneNiveau) => string; lignes: LigneNiveau[]; niveau: 'adsets' | 'ads'; coche: { ids: string[]; lien: (id: string) => string }; segmentsDe: (id: string) => Segment[]; decision: boolean; cols: ColonneTableau[]; plusDe: Map<string, Plus> | null; campagneDe: (id: string) => LigneBuying | undefined; groupes: { liste: Groupe<LigneNiveau>[]; plies: string[]; lien: (cle: string) => string } | null; avantDe?: (l: LigneNiveau) => Sac | null; pourquoi?: (id: string) => string; repereDe?: (campagneId: string, resultatType: string) => Repere | undefined }) {
  if (lignes.length === 0) return <p className="sous" style={{ padding: 20 }}>{niveau === 'adsets' ? 'Aucun ad set ici.' : 'Aucune pub ici.'}</p>
  const ads = niveau === 'ads'
  const sacs = (l: LigneNiveau[]) => l.map((x) => sacDe(x.chiffres, x.devise, plusDe?.get(x.id) ?? null))
  const combien = (n: number) => `${n} ${niveau === 'adsets' ? 'ad set' : 'ad'}${n > 1 ? 's' : ''}`
  const nomColonne = niveau === 'adsets' ? 'Ad set' : 'Ad'
  const plan = planColonnes({ largeurs, coche: true, nom: nomColonne, departNom: 320, creatif: ads, decision, cols, tri: tri ? estTriable : undefined })
  return (
    <>
      <div className="tableau buying-table">
        <table className="reglable" style={{ width: largeurTotale(plan), minWidth: '100%' }}>
          <ColGroupe plan={plan} />
          <thead>
            <tr>
              <th scope="col"><span className="hors-ecran">Cocher</span></th>
              <th scope="col"><span className="hors-ecran">Allumé</span></th>
              <th scope="col" aria-sort={tri && tri.cle === 'nom' ? (tri.sens === 'asc' ? 'ascending' : 'descending') : undefined}>
                <TitreTri cle="nom" nom={nomColonne} tri={tri} texte />
                <PoigneeColonne cle="nom" nom={nomColonne} plateforme="meta" />
              </th>
              {ads && (
                <th scope="col">
                  Créatif
                  <PoigneeColonne cle="creatif" nom="Créatif" plateforme="meta" />
                </th>
              )}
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
            {(groupes ? groupes.liste : [{ cle: '', nom: '', lignes } as Groupe<LigneNiveau>]).map((g) => (
              <Fragment key={g.cle}>
                {groupes && <LigneSomme titre={g.nom} detail={combien(g.lignes.length)} sacs={sacs(g.lignes)} cols={cols} decision={decision} creatif={ads} href={groupes.lien(g.cle)} plie={groupes.plies.includes(g.cle)} classe={`ligne-groupe${g.ton ? ' attention' : ''}`} />}
                {!(groupes && groupes.plies.includes(g.cle)) && g.lignes.map((l) => {
              const d = diffusionMeta(l.etat, { masculin: niveau === 'adsets', apprentissage: l.apprentissage })
              const b = l.budget?.jour ? { n: l.budget.jour, sous: 'Quotidien' } : l.budget?.total ? { n: l.budget.total, sous: 'Au total' } : null
              // L'interrupteur montre celui de l'objet lui-même (comme dans Meta) ; la colonne Diffusion dit s'il diffuse vraiment.
              const on = l.statut ? l.statut === 'ACTIVE' : l.etat === 'ACTIVE'
              const fini = ['ARCHIVED', 'DELETED'].includes(l.etat) || ['ARCHIVED', 'DELETED'].includes(l.statut)
              const cochee = coche.ids.includes(l.id)
              const format = formatVisuel(l.creatif?.largeur ?? null, l.creatif?.hauteur ?? null)
              const sac = sacDe(l.chiffres, l.devise, plusDe?.get(l.id) ?? null)
              const cellule = (col: ColonneTableau): ReactNode => {
                const chiffre = mesure(col, sac)
                if (chiffre !== undefined) return comparee(col, chiffre, sac, avantDe?.(l), pourquoi?.(l.id), note(col, sac, repereDe?.(l.campagne.id, sac?.resultat_type ?? '')))
                const deRubis = rubis(col.cle, campagneDe(l.campagne.id))
                if (deRubis !== undefined) return deRubis
                switch (col.cle) {
                  case 'diffusion':
                    return (
                      <span className="diffusion">
                        <span className="point" style={{ background: d.ton === 'ok' ? 'var(--vert)' : d.ton === 'attention' ? '#c98a12' : d.ton === 'alerte' ? 'var(--sombre)' : '#c7c7cf' }} />
                        {d.label}
                      </span>
                    )
                  case 'budget':
                    return b ? (
                      <div className="deux-lignes">
                        <span className="fort">{enDollarsSiPossible(b.n, l.devise, null).dit}</span>
                        <span className="petit">{b.sous}</span>
                      </div>
                    ) : niveau === 'adsets' ? (
                      <span className="petit">Sur la campagne</span>
                    ) : (
                      VIDE
                    )
                  case 'debut':
                    return l.debut ? dateFr(jourDe(l.debut)) : VIDE
                  case 'fin':
                    return l.fin ? dateFr(jourDe(l.fin)) : 'Continue'
                  default:
                    return VIDE
                }
              }
              return (
                <Fragment key={l.id}>
                  <tr className={ads && cochee ? 'ligne-cochee' : undefined}>
                    <td><Case on={cochee} href={coche.lien(l.id)} /></td>
                    <td>
                      {pilote && !fini ? (
                        <Link href={pilote(l)} scroll={false} className={`allume-meta${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={on ? 'Allumé : mettre en pause chez Meta' : 'En pause : allumer chez Meta'} title={on ? 'Mettre en pause chez Meta' : 'Allumer chez Meta'}>
                          <span />
                        </Link>
                      ) : (
                        <span className={`allume-meta${on ? ' on' : ''} inactif`} role="switch" aria-checked={on} aria-disabled="true" aria-label={on ? 'Allumé' : 'En pause'} title={fini ? 'Archivé ou supprimé chez Meta : ne se rallume pas d’ici' : 'Meta n’est pas relié'}>
                          <span />
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="deux-lignes" style={{ gap: 4 }}>
                        <span className="fort" style={{ overflowWrap: 'anywhere' }}>{l.nom || 'Sans nom'}</span>
                        <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                          {l.campagne.nom}
                          {l.adset ? ` › ${l.adset.nom}` : ''}
                        </span>
                        <span className="ligne" style={{ gap: 12, marginTop: 2 }}>
                          <Link href={`/campagnes/meta/${l.campagne.id}`} className="lien petit">Détail</Link>
                          <a href={`https://adsmanager.facebook.com/adsmanager/manage/${niveau === 'adsets' ? 'adsets' : 'ads'}?act=${l.compte}&${niveau === 'adsets' ? 'selected_adset_ids' : 'selected_ad_ids'}=${l.id}`} target="_blank" rel="noreferrer" className="lien petit" style={{ color: 'var(--gris)' }}>
                            Ouvrir dans Meta
                          </a>
                        </span>
                      </div>
                    </td>
                    {ads && (
                      <td>
                        <div className="pub-creatif">
                          <VignettePub ad={l.id} nom={l.nom} genre={l.creatif?.genre ?? ''} vignette={l.creatif?.vignette ?? ''} />
                          {l.creatif?.genre && (
                            <span className="petit">
                              {l.creatif.genre === 'video' ? 'Vidéo' : 'Image'}
                              {format && (
                                <>
                                  <br />
                                  {format}
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </td>
                    )}
                    {decision && <td />}
                    {cols.map((col) => (
                      <Cellule key={col.cle} col={col}>
                        {cellule(col)}
                      </Cellule>
                    ))}
                  </tr>
                  <Segments segments={segmentsDe(l.id)} devise={l.devise} decision={decision} cols={cols} creatif={ads} />
                </Fragment>
              )
            })}
              </Fragment>
            ))}
            {groupes && <LigneSomme titre="Total" detail={combien(lignes.length)} sacs={sacs(lignes)} cols={cols} decision={decision} creatif={ads} classe="total-groupe" />}
          </tbody>
        </table>
      </div>
      {ads && <p className="petit buying-pied">Un clic sur la vignette ouvre le créatif en grand (vidéo ou image), comme dans Créatifs.</p>}
    </>
  )
}

// ---------- Les segments d'une répartition ----------

// Les segments d'une ligne (par âge, placement, wilaya, jour…) : les mêmes colonnes, et un badge de décision quand il y en a un.
// Un segment n'a ni couverture ni colonnes Vidéo et Interactions : ces cases restent vides, comme ce qui ne se découpe pas (budget, fin…).
const SANS_SEGMENT = new Set(['couverture', 'repetition', 'cout_1000_personnes', ...DE_PLUS])
export function Segments({ segments, devise, decision, cols, creatif = false }: { segments: Segment[]; devise: string; decision: boolean; cols: ColonneTableau[]; creatif?: boolean }) {
  return (
    <>
      {segments.map((s) => {
        const sac: Sac = { devise, depense: s.depense, dollars: s.dollars, impressions: s.impressions, couverture: null, clics: s.clics, clics_lien: s.clics_lien, resultats: s.resultats, resultat_type: s.resultat_type, plus: null }
        return (
          <tr key={s.cle} className="ligne-segment">
            <td />
            <td />
            <td>
              <span className="segment-nom">{s.nom}</span>
            </td>
            {creatif && <td />}
            {decision && (
              <td>
                {s.badge ? (
                  <div className="segment-decision">
                    <span className={`creatif-badge ${BADGES_SEGMENT[s.badge].ton}`}>{BADGES_SEGMENT[s.badge].nom}</span>
                    <span className="petit">{s.pourquoi}</span>
                  </div>
                ) : (
                  VIDE
                )}
              </td>
            )}
            {cols.map((col) => (
              <Cellule key={col.cle} col={col}>
                {SANS_SEGMENT.has(col.cle) ? null : (mesure(col, sac, { segment: true, part: s.part }) ?? null)}
              </Cellule>
            ))}
          </tr>
        )
      })}
    </>
  )
}
