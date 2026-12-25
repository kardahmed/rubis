import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense, type ReactNode } from 'react'
import { joursRestants } from '@/lib/ads'
import { analyserCampagnes, besoinsPersonnes } from '@/lib/analyse-campagnes'
import { partDe } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import {
  ETATS_CAMPAGNE_CLIENT,
  caseTotal,
  colonnesDuClient,
  colonnesTableauClient,
  direCase,
  filtrerCampagnes,
  libelleBudgetClient,
  ligneCampagne,
  parResultat,
  valeurCase,
  type ChoixColonnes,
  type ColonneClient,
  type FiltresCampagnes,
  type LigneCampagne,
  type Ensembles,
} from '@/lib/colonnes-client'
import { couvertureDesCampagnes } from '@/lib/couverture-meta'
import { couvertureTiktokDesCampagnes } from '@/lib/couverture-tiktok'
import type { CampagneClient, MesAds } from '@/lib/espace-client'
import { da, nombre } from '@/lib/format'
import { AnalyseCampagnes } from './AnalyseCampagnes'
import { MenuColonnesClient } from './MenuColonnesClient'
import { MenuFiltre } from './MenuFiltre'
import { RechercheCampagnes } from './RechercheCampagnes'
import { PastilleCampagneClient } from './espace'
import { Ecart, NomCampagne } from './plan'

// Les campagnes d'un client, comme dans un gestionnaire de publicités (maquettes validées le 17/12/2026) : un tableau dans un
// cadre où l'on descend, des colonnes au choix parmi celles que je lui autorise, une recherche, quatre filtres, et une ligne
// de total qui suit ce qui est affiché. Tout est en dinars, au prix convenu : ni dollars, ni coût, ni compte pub.

const VIDE = <span className="sous">—</span>
const deux = (haut: string, bas?: string) => (
  <div className="deux-lignes">
    <span className="fort">{haut}</span>
    {bas && <span className="petit">{bas}</span>}
  </div>
)
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Les filtres reçus dans l'adresse : une valeur qui n'existe pas chez ce client ne filtre rien.
export function lireFiltres(p: Record<string, string | string[] | undefined>): FiltresCampagnes {
  const un = (v: string | string[] | undefined) => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim().slice(0, 120)
  return { q: un(p.q), budget: un(p.budget), plateforme: un(p.plateforme), type: un(p.type), etat: un(p.etat) }
}
// L'onglet « Analyse » des campagnes, pris dans l'adresse (?campagnes=analyse) ; sinon le tableau.
export const lireAnalyse = (p: Record<string, string | string[] | undefined>) => (Array.isArray(p.campagnes) ? p.campagnes[0] : p.campagnes) === 'analyse'

function Case({ col, l, jour }: { col: ColonneClient; l: LigneCampagne; jour: string }) {
  const c = l.c
  if (col.cle === 'etat')
    return (
      <td>
        <PastilleCampagneClient etat={c.etat} />
      </td>
    )
  if (col.cle === 'debut') return <td style={{ whiteSpace: 'nowrap' }}>{c.debut ? dateFr(c.debut) : <span className="sous">À fixer</span>}</td>
  if (col.cle === 'fin') {
    const restants = c.fin ? joursRestants(c.fin, jour) : null
    return (
      <td style={{ whiteSpace: 'nowrap' }}>
        {c.fin ? (
          <div className="deux-lignes">
            <span>{dateFr(c.fin)}</span>
            {(c.etat === 'encours' || c.etat === 'pause') && restants !== null && restants >= 0 && (
              <span className="petit">
                {pluriel(restants, 'jour')} {restants > 1 ? 'restants' : 'restant'}
              </span>
            )}
          </div>
        ) : (
          <span className="sous">À fixer</span>
        )}
      </td>
    )
  }
  let contenu: ReactNode
  if (col.cle === 'resultats') contenu = l.lancee ? deux(nombre(c.resultat), l.resultats) : VIDE
  else if (col.cle === 'objectif_calcule') contenu = c.objectif_calcule > 0 ? deux(nombre(c.objectif_calcule), l.resultats) : VIDE
  else if (col.cle === 'ecart') contenu = l.lancee ? <Ecart resultat={c.resultat} objectif={c.objectif_calcule} retard={false} /> : VIDE
  else if (col.cle === 'consomme')
    // Rattachée sans bon de commande (rapport) : pas de budget, pas de consommé.
    contenu = !c.budget_id ? VIDE : l.lancee ? (
      deux(da(c.consomme_da), `${partDe(c.consomme_da, c.budget_da) || '0\u00A0%'} de son budget`)
    ) : (
      <div className="deux-lignes">
        <span className="sous">—</span>
        <span className="petit">sur {da(c.budget_da)}</span>
      </div>
    )
  else {
    const v = valeurCase(l, col.cle)
    contenu = v === null ? VIDE : col.cle === 'cout_resultat' ? deux(direCase(col.cle, v), parResultat(l.objectif)) : direCase(col.cle, v)
  }
  return <td className={col.droite ? 'num' : undefined}>{contenu}</td>
}

const enGris = (haut: string, bas?: string) => (
  <div className="deux-lignes">
    <span className="sous">{haut}</span>
    {bas && <span className="petit">{bas}</span>}
  </div>
)

// La ligne de total, comme celle du bas de Meta : la couverture sans doublon arrive de Meta et de TikTok (en attendant, « — »).
function Total({ cols, lignes, ensembles }: { cols: ColonneClient[]; lignes: LigneCampagne[]; ensembles?: Ensembles | null }) {
  return (
    <tr className="total">
      <td className="fort">{lignes.length > 1 ? `Total des ${lignes.length} campagnes` : 'Total de la campagne'}</td>
      {cols.map((col) => {
        const t = caseTotal(col.cle, lignes, ensembles)
        if (t.genre === 'vide') return <td key={col.cle} />
        if (t.genre === 'tiret')
          return (
            <td key={col.cle} className="num">
              {VIDE}
            </td>
          )
        return (
          <td key={col.cle} className="num">
            {t.sourd ? (
              enGris(t.lignes[0].haut, t.lignes[0].bas)
            ) : t.lignes.length === 1 ? (
              deux(t.lignes[0].haut, t.lignes[0].bas)
            ) : (
              <div className="pile" style={{ gap: 6 }}>
                {t.lignes.map((x) => (
                  <div key={`${x.haut} ${x.bas ?? ''}`}>{deux(x.haut, x.bas)}</div>
                ))}
              </div>
            )}
          </td>
        )
      })}
    </tr>
  )
}

async function TotalAvecMeta({ cols, lignes }: { cols: ColonneClient[]; lignes: LigneCampagne[] }) {
  // Au moment de la demande seulement : Meta et TikTok sont lus avec la connexion de l'agence, jamais pendant le rendu statique.
  await connection()
  const ids = lignes.map((l) => l.c.id)
  const [meta, tiktok] = await Promise.all([couvertureDesCampagnes(ids), couvertureTiktokDesCampagnes(ids)])
  return <Total cols={cols} lignes={lignes} ensembles={{ meta, tiktok }} />
}

// L'onglet « Analyse » (maquette validée le 25/12/2026). Les personnes touchées de chaque plateforme : une seule campagne
// donne les siennes ; plusieurs se lisent sans doublon chez Meta et chez TikTok, au moment de la demande seulement.
function Analyse({ lignes, caches }: { lignes: LigneCampagne[]; caches: string[] }) {
  const besoins = besoinsPersonnes(lignes)
  if (besoins.some((b) => b.ids)) {
    return (
      <Suspense fallback={<AnalyseCampagnes analyse={analyserCampagnes(lignes, caches, null)} />}>
        <AnalyseAvecPersonnes lignes={lignes} caches={caches} />
      </Suspense>
    )
  }
  const personnes = Object.fromEntries(besoins.map((b) => [b.plateforme, b.seule]))
  return <AnalyseCampagnes analyse={analyserCampagnes(lignes, caches, personnes)} />
}

async function AnalyseAvecPersonnes({ lignes, caches }: { lignes: LigneCampagne[]; caches: string[] }) {
  await connection()
  const lues = await Promise.all(
    besoinsPersonnes(lignes).map(async (b): Promise<[string, number | null]> => {
      if (b.seule !== null) return [b.plateforme, b.seule]
      if (!b.ids) return [b.plateforme, null]
      const ensemble = await (b.plateforme === 'TikTok' ? couvertureTiktokDesCampagnes(b.ids) : couvertureDesCampagnes(b.ids))
      return [b.plateforme, ensemble && ensemble.couverture > 0 ? ensemble.couverture : null]
    }),
  )
  return <AnalyseCampagnes analyse={analyserCampagnes(lignes, caches, Object.fromEntries(lues))} />
}

export function CampagnesClient({
  ads,
  campagnes,
  jour,
  vous,
  base,
  filtres,
  choix,
  rapport = false,
  garde = [],
  vue = '',
  analyse = false,
}: {
  ads: MesAds
  // Les campagnes dans l'ordre de la page : celles des budgets en cours d'abord, les terminées à la fin.
  campagnes: CampagneClient[]
  jour: string
  vous: boolean
  // L'adresse de la page, pour les liens des filtres.
  base: string
  filtres: FiltresCampagnes
  choix: ChoixColonnes
  // Le rapport d'un client (maquette validée le 17/12/2026) : ni recherche, ni filtres, ni choix des colonnes.
  rapport?: boolean
  // Les autres choix de l'adresse que les filtres gardent (la société choisie d'un espace de groupe).
  garde?: [string, string][]
  // Le client, dans la vue client de sa fiche : le choix des colonnes n'y vaut que pour moi.
  vue?: string
  // L'onglet « Analyse » à la place du tableau (maquette validée le 25/12/2026) : les mêmes filtres valent pour les deux.
  analyse?: boolean
}) {
  const actuel = colonnesDuClient(choix, ads.indicateurs_caches)
  const cols = colonnesTableauClient(actuel.cles)

  // Ce que les filtres proposent : seulement ce que ce client a.
  const budgets = ads.budgets.filter((b) => campagnes.some((c) => c.budget_id === b.id))
  const plateformes = [...new Set(campagnes.map((c) => c.plateforme).filter(Boolean))]
  const types = [...new Set(campagnes.map((c) => c.objectif).filter(Boolean))]
  const etats = ETATS_CAMPAGNE_CLIENT.filter(([e]) => campagnes.some((c) => c.etat === e))
  const f: FiltresCampagnes = {
    q: filtres.q,
    budget: budgets.some((b) => b.id === filtres.budget) ? filtres.budget : '',
    plateforme: plateformes.includes(filtres.plateforme) ? filtres.plateforme : '',
    type: types.includes(filtres.type) ? filtres.type : '',
    etat: etats.some(([e]) => e === filtres.etat) ? filtres.etat : '',
  }
  // Les filtres et la recherche gardent l'onglet ouvert ; les onglets gardent les filtres.
  const pris = (x: FiltresCampagnes, enAnalyse = analyse): [string, string][] => [
    ...garde,
    ...(enAnalyse ? ([['campagnes', 'analyse']] as [string, string][]) : []),
    ...(['budget', 'plateforme', 'type', 'etat'] as const).flatMap((k): [string, string][] => (x[k] ? [[k, x[k]]] : [])),
  ]
  const lien = (change: Partial<FiltresCampagnes>, enAnalyse = analyse) => {
    const x = { ...f, ...change }
    const p = new URLSearchParams(pris(x, enAnalyse))
    if (x.q) p.set('q', x.q)
    const suite = p.toString()
    return `${base}${suite ? `?${suite}` : ''}`
  }
  const lignes = filtrerCampagnes(campagnes, ads.budgets, f).map((c) => ligneCampagne(c, ads.budgets))
  const budgetPris = budgets.find((b) => b.id === f.budget)

  return (
    <section className="pile" id="campagnes">
      <div className="ligne entre">
        <h2>Campagnes</h2>
        {campagnes.length > 0 && !rapport && (
          <div className="ligne">
            {!analyse && <MenuColonnesClient actuel={actuel} caches={ads.indicateurs_caches} vue={vue} />}
            <nav className="onglets controle" aria-label="Vue des campagnes">
              <Link href={lien({}, false)} aria-current={analyse ? undefined : 'true'} scroll={false}>
                Tableau
              </Link>
              <Link href={lien({}, true)} aria-current={analyse ? 'true' : undefined} scroll={false}>
                Analyse
              </Link>
            </nav>
          </div>
        )}
      </div>
      {campagnes.length === 0 ? (
        <p className="sous">{rapport ? 'Aucune campagne sur cette période.' : vous ? 'Aucune campagne pour l’instant. Votre agence prépare votre plan média : vos campagnes apparaîtront ici.' : 'Aucune campagne pour ce client pour l’instant.'}</p>
      ) : (
        <>
          {!rapport && (
          <div className="ligne campagnes-outils">
            <RechercheCampagnes base={base} q={f.q} garde={pris(f)} />
            <MenuFiltre
              radio
              label="Budget"
              valeur={budgetPris ? libelleBudgetClient(budgetPris) : 'Tous'}
              actif={Boolean(budgetPris)}
              choix={[{ label: 'Tous les budgets', href: lien({ budget: '' }), on: !f.budget }, ...budgets.map((b) => ({ label: libelleBudgetClient(b), href: lien({ budget: b.id }), on: f.budget === b.id }))]}
            />
            <MenuFiltre
              radio
              label="Plateforme"
              valeur={f.plateforme || 'Toutes'}
              actif={Boolean(f.plateforme)}
              choix={[{ label: 'Toutes les plateformes', href: lien({ plateforme: '' }), on: !f.plateforme }, ...plateformes.map((p) => ({ label: p, href: lien({ plateforme: p }), on: f.plateforme === p }))]}
            />
            <MenuFiltre
              radio
              label="Type de campagne"
              valeur={f.type || 'Tous'}
              actif={Boolean(f.type)}
              choix={[{ label: 'Tous les types', href: lien({ type: '' }), on: !f.type }, ...types.map((t) => ({ label: t, href: lien({ type: t }), on: f.type === t }))]}
            />
            <MenuFiltre
              radio
              label="État"
              valeur={etats.find(([e]) => e === f.etat)?.[1] ?? 'Tous'}
              actif={Boolean(f.etat)}
              choix={[{ label: 'Tous les états', href: lien({ etat: '' }), on: !f.etat }, ...etats.map(([e, nom]) => ({ label: nom, href: lien({ etat: e }), on: f.etat === e }))]}
            />
          </div>
          )}
          {analyse ? (
            lignes.length === 0 ? (
              <p className="sous">Aucune campagne ne correspond.</p>
            ) : (
              <Analyse lignes={lignes} caches={ads.indicateurs_caches} />
            )
          ) : (
          <div className="tableau bloc buying-table serre cadre-campagnes" role="region" aria-label="Campagnes" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  {cols.map((col) => (
                    <th key={col.cle} scope="col" className={col.droite ? 'num' : undefined}>
                      {col.nom}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.c.id}>
                    <td>
                      <div className="deux-lignes" title={l.c.nom}>
                        <NomCampagne nom={l.c.nom} />
                        <span className="petit">{[l.c.plateforme, l.c.objectif, l.c.zone].filter(Boolean).join(', ')}</span>
                      </div>
                    </td>
                    {cols.map((col) => (
                      <Case key={col.cle} col={col} l={l} jour={jour} />
                    ))}
                  </tr>
                ))}
                {lignes.length === 0 ? (
                  <tr>
                    <td colSpan={cols.length + 1} className="sous">
                      Aucune campagne ne correspond.
                    </td>
                  </tr>
                ) : cols.some((c) => c.cle === 'couverture' || c.cle === 'repetition' || c.cle === 'cout_1000_personnes') ? (
                  <Suspense fallback={<Total cols={cols} lignes={lignes} />}>
                    <TotalAvecMeta cols={cols} lignes={lignes} />
                  </Suspense>
                ) : (
                  <Total cols={cols} lignes={lignes} />
                )}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}
    </section>
  )
}
