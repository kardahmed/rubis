import Link from 'next/link'
import { Fragment } from 'react'
import { ChoixDates } from '@/components/ChoixDates'
import { MenuColonnes, type ApercuLigne } from '@/components/MenuColonnes'
import { MenuFiltre } from '@/components/MenuFiltre'
import { Remarque } from '@/components/plan'
import { DiffusionTiktok } from '@/components/tiktok-campagnes'
import { Entete, Icone, Message, classeBouton } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { colonnesAffichees, colonnesDuTableau, type ColonneTableau } from '@/lib/colonnes'
import { CATALOGUE_TIKTOK, MESURES_TIKTOK } from '@/lib/colonnes-tiktok'
import { compterCampagnesMeta, lireBuyingTiktok, lireDatesCampagnesTiktok, lireNiveauTiktok, supprimeeTiktok, type ChiffresTiktokPeriode, type LigneNiveauTiktok, type LigneTiktok } from '@/lib/donnees-buying-tiktok'
import { lireReglagesColonnes } from '@/lib/donnees-colonnes'
import { nombre, usd } from '@/lib/format'
import { enDollarsSiPossible } from '@/lib/meta-libelles'
import { paramsPeriode, periodeDe } from '@/lib/periodes'
import { BADGES_SEGMENT, type BadgeSegment, type NiveauRepartition } from '@/lib/repartitions'
import { REPARTITIONS_TIKTOK, lireRepartitionTiktok, type ParentTiktok } from '@/lib/repartitions-tiktok'
import { lienAdsManagerTiktok } from '@/lib/tiktok-envoi'
import { objectifTiktok, resultatCampagneTiktok, type ResultatTiktok } from '@/lib/tiktok-libelles'
import { ColGroupe } from './tableau'
import { Cases, EnTetesTiktok, LigneTotalTiktok, SegmentsTiktok, VIDE, planTiktok, sacTiktok, valeurMesureTiktok } from './tableau-tiktok'
import { largeurTotale } from '@/lib/largeurs'
import { FraicheurLecture } from '@/components/FraicheurLecture'
import { fraicheur } from '@/lib/fraicheur'
import { createClient } from '@/lib/supabase/server'

// Media buying, onglet TikTok (maquette validée le 24/12/2026) : la page Meta, pour ce qui est chez TikTok. L'interrupteur
// comme Meta (lot D, maquette validée le 24/12/2026). Les colonnes au choix et la répartition comme Meta (lot E, maquette
// validée le 25/12/2026) ; pas encore de regroupement, de comparaison ni d'attribution en lot.

type Params = Record<string, string | string[] | undefined>
const SAISIE = 'Rechercher par nom, client, bon de commande ou objectif'
const TONS: Record<LigneTiktok['statut'], [string, string]> = {
  brouillon: ['Brouillon', '#c98a12'],
  active: ['Active', 'var(--vert)'],
  pause: ['En pause', '#c7c7cf'],
  terminee: ['Terminée', 'var(--gris)'],
}
const VUES: [string, string][] = [
  ['', 'Toutes les campagnes'],
  ['actives', 'Actives'],
  ['brouillons', 'Brouillons'],
  ['pause', 'En pause'],
  ['non-attribuees', 'Non attribuées'],
  ['diffuse', 'A été diffusé'],
  ['terminees', 'Terminées'],
]
const ATTRIBUEE: Record<string, string> = {
  renommee: 'Campagne attribuée : elle est dans le plan du bon de commande, et son nom a changé chez TikTok.',
  ok: 'Campagne attribuée : elle est dans le plan du bon de commande. TikTok n’a pas accepté le nouveau nom : elle garde son ancien nom chez TikTok.',
  interne: 'Campagne attribuée à toi : sa dépense est comptée, elle ne sera jamais facturée.',
  rattachee: 'Campagne rattachée au client, sans bon de commande.',
}
// Les onglets Meta et TikTok, en haut de Media buying (et de l'onglet Ads de la fiche d'un client).
export function OngletsPlateforme({ actif, base, meta, tiktok }: { actif: 'meta' | 'tiktok'; base: string; meta: number; tiktok: number }) {
  return (
    <nav className="onglets controle" aria-label="Plateforme" style={{ alignSelf: 'flex-start' }}>
      <Link href={base} aria-current={actif === 'meta' ? 'true' : undefined} scroll={false}>
        Meta <span>{meta}</span>
      </Link>
      <Link href={`${base}?plateforme=tiktok`} aria-current={actif === 'tiktok' ? 'true' : undefined} scroll={false}>
        TikTok <span>{tiktok}</span>
      </Link>
    </nav>
  )
}

// Le résultat d'une ligne : celui de l'objectif du plan quand la campagne est reliée, sinon celui de TikTok. Sur une période,
// des personnes touchées ne se comptent pas.
function resultatDe(c: ChiffresTiktokPeriode | null, objectif: string, plan: string | null): ResultatTiktok | null {
  if (!c) return null
  const r = resultatCampagneTiktok({ ...c, couverture: c.couverture ?? 0 }, objectif, plan)
  return r && r.nom === 'personnes touchées' && c.couverture === null ? null : r
}
// Le budget d'une campagne de TikTok : par jour ou au total ; sans budget de campagne, celui que le plan lui réserve.
function Budget({ l }: { l: LigneTiktok }) {
  const { budget, mode_budget: mode, compte } = l.tiktok
  if (budget && budget > 0 && !/INFINITE/.test(mode)) {
    return (
      <div className="deux-lignes">
        <span className="fort">{enDollarsSiPossible(budget, compte.devise, null).dit}</span>
        <span className="petit">{/DAY|DAILY/.test(mode) ? 'Quotidien' : 'Au total'}</span>
      </div>
    )
  }
  if (l.plan) {
    return (
      <div className="deux-lignes">
        <span className="fort">{usd(l.plan.budget_usd)}</span>
        <span className="petit">Au total, prévu</span>
      </div>
    )
  }
  return VIDE
}

function LigneCampagne({ l, cols, decision, dates }: { l: LigneTiktok; cols: ColonneTableau[]; decision: boolean; dates: { debut: string | null; fin: string | null } | undefined }) {
  const p = l.plan
  const c = l.tiktok
  const libre = !p && !l.interne && !l.rattache
  const editeur = p ? `/clients/${p.budget.client_id}/budgets/${p.budget.id}/editeur?campagne=${p.id}` : null
  const r = resultatDe(l.chiffres, c.objectif, p?.objectif ?? null)
  // Attribuée, publiée et pas terminée : l'interrupteur ouvre « Actions sur la campagne », comme Meta ; la pause et la
  // reprise partent d'abord chez TikTok. Sinon il est grisé, la raison au survol.
  const basculer = p && l.statut !== 'brouillon' && l.statut !== 'terminee' ? `/plan/actions?id=${p.id}` : null
  const on = l.statut === 'active'
  const rond = (
    <span className={`allume-meta${on ? ' on' : ''}${basculer ? '' : ' inactif'}`} role="switch" aria-checked={on} aria-label={on ? 'Allumée : mettre en pause' : 'En pause : allumer'}>
      <span />
    </span>
  )
  return (
    <tr className={l.statut === 'brouillon' ? 'ligne-brouillon' : l.statut === 'terminee' ? 'ligne-suivie' : libre ? 'ligne-libre' : undefined}>
      <td>
        {basculer ? (
          <Link href={basculer} title={on ? 'Mettre en pause chez TikTok' : 'Allumer chez TikTok'}>
            {rond}
          </Link>
        ) : (
          <span title={!p ? 'Attribue-la pour la piloter d’ici' : l.statut === 'brouillon' ? 'Pas encore publiée' : 'Terminée dans le planning'}>{rond}</span>
        )}
      </td>
      <td>
        <div className="deux-lignes" style={{ gap: 4 }}>
          <Link href={`/campagnes/tiktok/${c.id}`} className="fort" style={{ color: 'inherit', overflowWrap: 'anywhere' }}>
            {c.nom || p?.nom || 'Campagne sans nom'}
          </Link>
          <span className="petit">
            {libre && <span className="buying-libre">Non attribuée</span>}
            {l.interne && <span className="buying-interne">Interne</span>}
            {p ? `${p.client_nom} · ${nomBudget(p.budget)}` : l.rattache ? `${l.rattache.client_nom} · Sans bon de commande` : l.interne ? 'Campagne à moi, jamais facturée' : 'Créée chez TikTok'}
            {` · ${objectifTiktok(c.objectif)}`}
          </span>
          <span className="ligne" style={{ gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
            {l.statut === 'brouillon' && p && (
              <>
                <Link href={`/campagnes/envoyer-tiktok/${p.id}`} className={classeBouton('principal')}>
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
            {libre && (
              <Link href={`/media-buying/attribuer-tiktok?tiktok=${c.id}`} className={classeBouton('principal')}>
                <Icone nom="clients" />
                Attribuer
              </Link>
            )}
            {(l.interne || l.rattache) && (
              <Link href={`/media-buying/attribuer-tiktok?tiktok=${c.id}`} className="lien petit">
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
            <a href={lienAdsManagerTiktok(c.compte.id)} target="_blank" rel="noreferrer" className="lien petit" style={{ color: 'var(--gris)' }}>
              Ouvrir dans TikTok
            </a>
          </span>
        </div>
      </td>
      {decision && <td />}
      <Cases
        cols={cols}
        sac={sacTiktok(l.chiffres, c.compte.devise, r)}
        campagne={l}
        propre={(cle) => {
          switch (cle) {
            case 'diffusion':
              return (
                <span className="diffusion">
                  <span className="point" style={{ background: TONS[l.statut][1] }} />
                  {TONS[l.statut][0]}
                </span>
              )
            case 'budget':
              return <Budget l={l} />
            case 'debut':
              return dates?.debut ? dateFr(jourDe(dates.debut)) : p?.debut ? dateFr(p.debut) : VIDE
            case 'fin':
              return dates?.fin ? dateFr(jourDe(dates.fin)) : p?.etat === 'terminee' && p.arretee_le ? dateFr(p.arretee_le) : 'Continue'
            case 'objectif_calcule':
              return p && p.objectif_calcule > 0 ? (
                <div className="deux-lignes">
                  <span className="fort">{nombre(p.objectif_calcule)}</span>
                </div>
              ) : (
                VIDE
              )
            case 'ecart':
              return p && r && p.objectif_calcule > 0 ? (
                <span className="fort" style={{ color: r.valeur >= p.objectif_calcule ? 'var(--vert)' : 'inherit' }}>
                  {r.valeur - p.objectif_calcule >= 0 ? '+' : ''}
                  {nombre(r.valeur - p.objectif_calcule)}
                </span>
              ) : (
                VIDE
              )
            default:
              return VIDE
          }
        }}
      />
    </tr>
  )
}

function LigneNiveau({ l, niveau, campagne, pilote, cols, decision }: { l: LigneNiveauTiktok; niveau: 'adsets' | 'ads'; campagne: LigneTiktok | undefined; pilote: string; cols: ColonneTableau[]; decision: boolean }) {
  const r = resultatDe(l.chiffres, campagne?.tiktok.objectif ?? '', campagne?.plan?.objectif ?? null)
  const on = l.etat === 'ENABLE'
  return (
    <tr>
      <td>
        {/* L'interrupteur : la fenêtre qui envoie l'ordre à TikTok, puis relit TikTok. Supprimé chez TikTok : grisé. */}
        {supprimeeTiktok(l) ? (
          <span className={`allume-meta${on ? ' on' : ''} inactif`} role="switch" aria-checked={on} aria-disabled="true" aria-label={on ? 'Allumé' : 'En pause'} title={niveau === 'ads' ? 'Supprimée chez TikTok : ne se rallume pas d’ici' : 'Supprimé chez TikTok : ne se rallume pas d’ici'}>
            <span />
          </span>
        ) : (
          <Link href={pilote} scroll={false} className={`allume-meta${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={on ? 'Allumé : mettre en pause chez TikTok' : 'En pause : allumer chez TikTok'} title={on ? 'Mettre en pause chez TikTok' : 'Allumer chez TikTok'}>
            <span />
          </Link>
        )}
      </td>
      <td>
        <div className="deux-lignes" style={{ gap: 4 }}>
          <span className="fort" style={{ overflowWrap: 'anywhere' }}>
            {l.nom || 'Sans nom'}
          </span>
          <span className="petit" style={{ overflowWrap: 'anywhere' }}>
            {l.campagne.nom}
            {niveau === 'ads' && l.adgroup ? ` › ${l.adgroup.nom}` : ''}
          </span>
          <span className="ligne" style={{ gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
            <Link href={`/campagnes/tiktok/${l.campagne.id}`} className="lien petit">
              Détail
            </Link>
            {campagne && (
              <a href={lienAdsManagerTiktok(campagne.tiktok.compte.id)} target="_blank" rel="noreferrer" className="lien petit" style={{ color: 'var(--gris)' }}>
                Ouvrir dans TikTok
              </a>
            )}
          </span>
        </div>
      </td>
      {decision && <td />}
      <Cases
        cols={cols}
        sac={sacTiktok(l.chiffres, l.devise, r)}
        campagne={campagne}
        propre={(cle) => {
          switch (cle) {
            case 'diffusion':
              return <DiffusionTiktok o={l} masculin={niveau === 'adsets'} />
            case 'debut':
              return l.debut ? dateFr(jourDe(l.debut)) : VIDE
            case 'fin':
              return l.fin ? dateFr(jourDe(l.fin)) : 'Continue'
            default:
              return VIDE
          }
        }}
      />
    </tr>
  )
}

export async function CorpsTiktok({ sp, client = '' }: { sp: Params; client?: string }) {
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const base = client ? `/clients/${client}` : '/media-buying'
  const vues = client ? VUES.filter(([v]) => v !== 'non-attribuees') : VUES
  const vue = vues.some(([v]) => v === un(sp.vue)) ? un(sp.vue) : ''
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au))
  const q = un(sp.q).trim()
  const compteChoisi = un(sp.compte)
  const niveau = un(sp.niveau) === 'adsets' ? 'adsets' : un(sp.niveau) === 'ads' ? 'ads' : ''
  // La répartition demandée (lot E) : l'âge, le genre, le placement et la wilaya par campagne et sans période (TikTok les donne
  // sur la dernière année, d'un bloc) ; le jour partout. Demandée ailleurs, elle reste choisie et une remarque dit où la voir.
  const niveauRep: NiveauRepartition = niveau === 'adsets' ? 'adset' : niveau === 'ads' ? 'ad' : 'campagne'
  const repChoisie = REPARTITIONS_TIKTOK.find((r) => r.cle === un(sp.rep)) ?? null
  const repAuNiveau = repChoisie && repChoisie.niveaux.includes(niveauRep) ? repChoisie : null
  const repSurPeriode = !!repAuNiveau && repAuNiveau.cle !== 'jour' && !!periode.depuis
  const rep = repAuNiveau && !repSurPeriode ? repAuNiveau : null
  const [toutes, nMeta, reglagesColonnes] = await Promise.all([lireBuyingTiktok(periode), compterCampagnesMeta(client), lireReglagesColonnes('tiktok')])
  const duClient = client ? toutes.filter((l) => (l.plan?.budget.client_id ?? l.rattache?.client_id) === client) : toutes
  const comptes = [...new Map(duClient.map((l) => [l.tiktok.compte.id, l.tiktok.compte])).values()]
  // L'heure des chiffres (maquette validée le 27/12/2026) : le compte choisi, sinon les comptes qui diffusent, sinon tous.
  const diffusent = [...new Set(duClient.filter((l) => l.statut === 'active').map((l) => l.tiktok.compte.id))]
  const concernes = compteChoisi ? [compteChoisi] : diffusent.length ? diffusent : comptes.map((c) => c.id)
  const frais = await fraicheur(await createClient(), 'tiktok', concernes, !periode.depuis)
  const duCompte = duClient.filter((l) => !compteChoisi || l.tiktok.compte.id === compteChoisi)
  const cherchees = duCompte.filter((l) => {
    if (!q) return true
    const t = [l.tiktok.nom, l.plan?.nom, l.plan?.client_nom, l.plan ? nomBudget(l.plan.budget) : '', l.rattache?.client_nom, objectifTiktok(l.tiktok.objectif), l.plan?.objectif].join(' ').toLowerCase()
    return t.includes(q.toLowerCase())
  })
  const nonAttribuee = (l: LigneTiktok) => !l.plan && !l.interne && !l.rattache
  const dans = (v: string) =>
    cherchees.filter((l) =>
      v === 'actives' ? l.statut === 'active' : v === 'brouillons' ? l.statut === 'brouillon' : v === 'pause' ? l.statut === 'pause' : v === 'terminees' ? l.statut === 'terminee' : v === 'non-attribuees' ? nonAttribuee(l) : v === 'diffuse' ? (l.chiffres?.impressions ?? 0) > 0 : true,
    )
  const affichees = dans(vue)
  // À attribuer : créées directement chez TikTok, et qui tournent ou ont été créées ces 30 derniers jours.
  const depuis30 = periodeDe('30').depuis ?? ''
  const aAttribuer = duCompte.filter((l) => nonAttribuee(l) && (l.statut === 'active' || (l.tiktok.cree_le ?? '').slice(0, 10) >= depuis30))
  const brouillons = duCompte.filter((l) => l.statut === 'brouillon')
  const adresse = (o: { vue?: string; niveau?: string; rep?: string }) => {
    const p = new URLSearchParams([['plateforme', 'tiktok']])
    const v = o.vue ?? vue
    const n = o.niveau ?? niveau
    if (v) p.set('vue', v)
    for (const [k, x] of paramsPeriode(periode)) p.set(k, x)
    if (q) p.set('q', q)
    if (compteChoisi) p.set('compte', compteChoisi)
    if (n) p.set('niveau', n)
    const r = o.rep ?? repChoisie?.cle ?? ''
    if (r) p.set('rep', r)
    return `${base}?${p.toString()}`
  }
  const lignesNiveau = niveau ? await lireNiveauTiktok(niveau === 'adsets' ? 'adgroup' : 'ad', affichees, periode) : []
  const campagneDe = new Map(toutes.map((l) => [l.id, l]))
  // Les colonnes choisies (préréglage de Rubis, un des miens, ou cochées à la main) : les mêmes sur les trois onglets.
  const { reglages, miens, indicateurs, largeurs } = reglagesColonnes
  const affiche = colonnesAffichees(reglages, miens, indicateurs, CATALOGUE_TIKTOK)
  const cols = colonnesDuTableau(affiche.cles, niveauRep, indicateurs, CATALOGUE_TIKTOK)
  // Le calendrier des campagnes : seulement si une colonne Début ou Fin est affichée.
  const dates = !niveau && cols.some((c) => c.cle === 'debut' || c.cle === 'fin') ? await lireDatesCampagnesTiktok(affichees.map((l) => l.id)).catch(() => new Map<string, { debut: string | null; fin: string | null }>()) : new Map<string, { debut: string | null; fin: string | null }>()
  // Les segments de chaque ligne affichée. Peu de lignes : tous les segments ; sinon les plus gros, et le reste regroupé.
  const tauxDe = (c: ChiffresTiktokPeriode | null, devise: string) => (devise === 'USD' ? 1 : c && c.depense > 0 && c.dollars !== null ? c.dollars / c.depense : null)
  const parents: ParentTiktok[] = niveau
    ? lignesNiveau.map((l) => {
        const c = campagneDe.get(l.campagne.id)
        return { id: l.id, devise: l.devise, taux: tauxDe(l.chiffres, l.devise), objectif: c?.tiktok.objectif ?? '', plan: c?.plan?.objectif ?? null }
      })
    : affichees.map((l) => ({ id: l.id, devise: l.tiktok.compte.devise, taux: tauxDe(l.chiffres, l.tiktok.compte.devise), objectif: l.tiktok.objectif, plan: l.plan?.objectif ?? null }))
  const segments = rep ? await lireRepartitionTiktok(rep.cle, niveauRep, parents, periode, parents.length <= 3) : null
  const decision = !!rep?.badges
  // La première ligne qui a des chiffres : la fenêtre « Créer un indicateur » y montre ce que donne la formule.
  let apercu: ApercuLigne | null = null
  const premiereLigne = niveau ? lignesNiveau.find((l) => l.chiffres) : affichees.find((l) => l.chiffres)
  if (premiereLigne) {
    const campagne = 'tiktok' in premiereLigne ? premiereLigne : campagneDe.get(premiereLigne.campagne.id)
    const devise = 'tiktok' in premiereLigne ? premiereLigne.tiktok.compte.devise : premiereLigne.devise
    const sac = sacTiktok(premiereLigne.chiffres, devise, resultatDe(premiereLigne.chiffres, campagne?.tiktok.objectif ?? '', campagne?.plan?.objectif ?? null))
    const nomLigne = 'tiktok' in premiereLigne ? premiereLigne.tiktok.nom || premiereLigne.plan?.nom : premiereLigne.nom
    if (sac) apercu = { nom: nomLigne || 'la première ligne', valeurs: Object.fromEntries(MESURES_TIKTOK.map(([m]) => [m, valeurMesureTiktok(sac, m)])) }
  }
  const premiere = niveau === 'adsets' ? 'Ad set' : niveau === 'ads' ? 'Ad' : 'Campagne'
  // L'interrupteur d'un ad set ou d'une pub : la fenêtre qui envoie l'ordre à TikTok, puis relit TikTok.
  const lienPilote = (l: LigneNiveauTiktok) =>
    `/media-buying/piloter-tiktok?${new URLSearchParams([['niveau', niveau === 'adsets' ? 'adgroup' : 'ad'], ['id', l.id], ['retour', adresse({}).split('?')[1] ?? ''], ...(client ? [['client', client] as [string, string]] : [])]).toString()}`
  const nom = (c: { nom: string; id: string; devise: string }) => `${c.nom || c.id} (${c.id}, ${c.devise})`

  return (
    <>
      {!client && <Entete titre="Media buying" sous="Tout ce qui est chez Meta et TikTok. Les brouillons du planning arrivent ici, ou tu crées directement et tu attribues après. Tu publies, puis tu pilotes." />}
      {!client && ATTRIBUEE[un(sp.attribuee)] && <Message genre="ok">{ATTRIBUEE[un(sp.attribuee)]}</Message>}
      <OngletsPlateforme actif="tiktok" base={base} meta={nMeta} tiktok={duClient.length} />

      <div className="ligne buying-barre">
        {comptes.length > 1 && (
          <form action={base} className="ligne buying-comptes" style={{ gap: 8 }}>
            <input type="hidden" name="plateforme" value="tiktok" />
            {vue && <input type="hidden" name="vue" value={vue} />}
            {repChoisie && <input type="hidden" name="rep" value={repChoisie.cle} />}
            {paramsPeriode(periode).map(([k, x]) => (
              <input key={k} type="hidden" name={k} value={x} />
            ))}
            <select name="compte" className="choix" defaultValue={compteChoisi} aria-label="Compte pub">
              <option value="">Tous les comptes pub</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {nom(c)}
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
            {nom(comptes[0])}
          </span>
        )}
        <span style={{ flex: 1 }} />
        <FraicheurLecture key={`${frais.lu}|${frais.reprise}`} plateforme="tiktok" comptes={frais.comptes.length ? frais.comptes : concernes} maximum={!periode.depuis} lu={frais.lu} reprise={frais.reprise} />
        {brouillons.length > 0 && (
          <Link href={brouillons.length === 1 && brouillons[0].plan ? `/campagnes/envoyer-tiktok/${brouillons[0].plan.id}` : adresse({ vue: 'brouillons' })} className={classeBouton('principal')}>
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
        <input type="hidden" name="plateforme" value="tiktok" />
        {vue && <input type="hidden" name="vue" value={vue} />}
        {paramsPeriode(periode).map(([k, x]) => (
          <input key={k} type="hidden" name={k} value={x} />
        ))}
        {compteChoisi && <input type="hidden" name="compte" value={compteChoisi} />}
        {repChoisie && <input type="hidden" name="rep" value={repChoisie.cle} />}
        <Icone nom="recherche" />
        <input type="search" name="q" defaultValue={q} placeholder={SAISIE} aria-label="Rechercher" />
      </form>

      {!client && aAttribuer.length > 0 && (
        <div className="buying-alerte">
          <Icone nom="alerte" />
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>
              {aAttribuer.length} campagne{aAttribuer.length > 1 ? 's' : ''} créée{aAttribuer.length > 1 ? 's' : ''} chez TikTok sans bon de commande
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
            <span className="sous">{affichees.length}</span>
          </Link>
          <Link href={adresse({ niveau: 'adsets' })} className={`buying-onglet${niveau === 'adsets' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="tableau" taille={16} />
            Ad sets
          </Link>
          <Link href={adresse({ niveau: 'ads' })} className={`buying-onglet${niveau === 'ads' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="image" taille={16} />
            Ads
          </Link>
          <span style={{ flex: 1 }} />
          <ChoixDates chemin={base} autres={adresse({}).split('?')[1] ?? ''} cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={aujourdhui()} />
        </div>
        <div className="ligne buying-outils">
          {comptes.length > 0 && (
            <a href={lienAdsManagerTiktok(compteChoisi || comptes[0].id)} target="_blank" rel="noreferrer" className={classeBouton('principal')}>
              <Icone nom="plus" />
              Créer
            </a>
          )}
          {!client && <span className="petit buying-aide">Créée chez TikTok, elle arrive ici à la prochaine lecture, « Non attribuée » : tu l’attribues ensuite à un bon de commande.</span>}
          <div className="ligne buying-menus">
            <MenuColonnes actuel={affiche} miens={miens} indicateurs={indicateurs} premiere={premiere} apercu={apercu} plateforme="tiktok" largeursReglees={Object.keys(largeurs).length > 0} />
            <MenuFiltre
              label="Répartition"
              valeur={repAuNiveau?.nom ?? 'Aucune'}
              actif={!!repAuNiveau}
              radio
              droite
              choix={[
                { label: 'Aucune', href: adresse({ rep: '' }), on: !repAuNiveau },
                ...REPARTITIONS_TIKTOK.filter((r) => r.niveaux.includes(niveauRep)).map((r, i, l) => ({ label: r.nom, href: adresse({ rep: r.cle }), on: repAuNiveau?.cle === r.cle, groupe: l[i - 1]?.groupe === r.groupe ? undefined : r.groupe })),
              ]}
            />
          </div>
        </div>
        {(niveau ? lignesNiveau.length === 0 : affichees.length === 0) ? (
          <p className="sous" style={{ padding: 20 }}>
            {!client && toutes.length === 0 ? 'Aucune campagne chez TikTok pour l’instant. Relie un compte pub dans Mes informations, TikTok.' : niveau === 'adsets' ? 'Aucun ad set ne correspond.' : niveau === 'ads' ? 'Aucune pub ne correspond.' : 'Aucune campagne ne correspond.'}
          </p>
        ) : (
          // La liste reste dans sa boîte, qui défile ; les titres des colonnes restent en haut.
          <div className="tableau buying-table" style={{ maxHeight: 620, overflow: 'auto' }}>
            <table className="reglable" style={{ width: largeurTotale(planTiktok(largeurs, premiere, cols, decision)), minWidth: '100%' }}>
              <ColGroupe plan={planTiktok(largeurs, premiere, cols, decision)} />
              <EnTetesTiktok premiere={premiere} cols={cols} decision={decision} />
              <tbody>
                {niveau
                  ? lignesNiveau.map((l) => (
                      <Fragment key={l.id}>
                        <LigneNiveau l={l} niveau={niveau} campagne={campagneDe.get(l.campagne.id)} pilote={lienPilote(l)} cols={cols} decision={decision} />
                        {segments && <SegmentsTiktok segments={segments.get(l.id) ?? []} devise={l.devise} decision={decision} cols={cols} />}
                      </Fragment>
                    ))
                  : affichees.map((l) => (
                      <Fragment key={l.id}>
                        <LigneCampagne l={l} cols={cols} decision={decision} dates={dates.get(l.id)} />
                        {segments && <SegmentsTiktok segments={segments.get(l.id) ?? []} devise={l.tiktok.compte.devise} decision={decision} cols={cols} />}
                      </Fragment>
                    ))}
                <LigneTotalTiktok lignes={niveau ? lignesNiveau : affichees} nom={niveau === 'adsets' ? 'ad set' : niveau === 'ads' ? 'pub' : 'campagne'} cols={cols} decision={decision} />
              </tbody>
            </table>
          </div>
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
            <b>Rubis ne change rien chez TikTok</b>
            <span className="petit">Le badge est un conseil. Un segment dans la moyenne n’a pas de badge. Toi seul pousses ou exclus un segment.</span>
          </div>
        </div>
      )}
      {rep && rep.cle !== 'jour' && <Remarque>Par âge, genre, placement et wilaya, TikTok ne donne pas les personnes touchées ni les vues : ces lignes montrent la dépense, les impressions, les clics et les conversions.</Remarque>}
      {rep && rep.cle !== 'jour' && <Remarque>Rubis lit chez TikTok la dernière année de répartitions : pour une campagne plus ancienne, leur somme est sous son total.</Remarque>}
      {rep && segments && segments.size === 0 && parents.length > 0 && <Remarque>Pas encore de chiffres pour « {rep.nom} » ici : {rep.cle === 'jour' ? 'les jours se remplissent à chaque lecture de TikTok' : 'Rubis lit ces répartitions chez TikTok une fois par jour'}.</Remarque>}
      {repChoisie && !repAuNiveau && <Remarque>« {repChoisie.nom} » n’est pas encore lu à ce niveau : cette répartition se voit dans l’onglet Campagnes.</Remarque>}
      {repSurPeriode && repAuNiveau && <Remarque>« {repAuNiveau.nom} » ne se découpe pas sur une période : TikTok donne cette répartition sur la dernière année, d’un bloc. Choisis « Maximum » pour la voir.</Remarque>}
      <Remarque>Interrupteur : pause ou reprise chez TikTok, après confirmation ; le budget reste réservé dans le planning. Arrêter : la campagne passe « Terminée » dans le planning et ce qu’elle n’a pas dépensé revient au reste à répartir.</Remarque>
      {periode.depuis && <Remarque>Sur une période, la couverture et la répétition ne se calculent pas (TikTok ne les additionne pas jour après jour) : choisis « Maximum » pour les voir.</Remarque>}
    </>
  )
}
