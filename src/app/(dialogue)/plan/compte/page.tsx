import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormCompte, type OptionCompte } from '@/components/FormCompte'
import { coutReel, ecrireCout, nomCout, objectifCalcule, trimestreDe, trouverObjectif } from '@/lib/ads'
import { aujourdhui } from '@/lib/calculs'
import { lireBudget, lireCampagne, listerComptesPub, listerCouts, listerCoutsReels } from '@/lib/donnees'
import { nombre, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Choisir le compte pub' }

// Choisir le compte pub d'une campagne (?id=…) : les comptes de sa plateforme, classés par coût réel constaté.
export default async function ChoisirCompte({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams
  const campagne = typeof id === 'string' ? await lireCampagne(id) : null
  if (!campagne) notFound()
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) notFound()
  const trimestre = trimestreDe(aujourdhui())
  const [comptes, couts, reels] = await Promise.all([listerComptesPub(), listerCouts(trimestre), listerCoutsReels(trimestre)])
  const o = trouverObjectif(campagne.objectif)
  const cpm = Boolean(o?.cpm)

  const lignes = comptes
    .filter((c) => !c.client_id && c.plateforme === campagne.plateforme && (!c.ferme_le || c.id === campagne.compte_id))
    .map((c) => {
      const regle = couts.find((x) => x.compte_id === c.id && x.objectif === campagne.objectif)?.cout ?? (c.id === campagne.compte_id ? campagne.cout : null)
      const constate = reels[`${c.id}|${campagne.objectif}`]
      const reel = constate ? coutReel(constate.depense, constate.resultat, cpm) : null
      return { c, regle, reel, retenu: reel ?? regle }
    })
    .sort((a, b) => (a.retenu ?? Infinity) - (b.retenu ?? Infinity))
  const compares = lignes.filter((l) => l.retenu !== null).length
  const options: OptionCompte[] = lignes.map((l, i) => ({
    id: l.c.id,
    nom: l.c.nom,
    devise: l.c.devise,
    actuel: l.c.id === campagne.compte_id,
    cout:
      l.reel !== null
        ? cpm
          ? `CPM réel ${ecrireCout(l.reel)}\u00A0$`
          : `${ecrireCout(l.reel)}\u00A0$ réel${o?.par ? ` par ${o.par}` : ''}`
        : l.regle
          ? `${nomCout(l.regle, o)}, ton coût de la période`
          : 'Coût de la période à régler',
    resultats: l.retenu ? `${nombre(objectifCalcule(campagne.budget_usd, l.retenu, cpm))} ${o?.resultats ?? 'résultats'}` : '',
    moinsCher: i === 0 && l.retenu !== null && compares > 1,
    choisissable: Boolean(l.regle),
  }))

  return (
    <FormCompte
      campagneId={campagne.id}
      sous={`Campagne du plan : ${campagne.plateforme}, ${campagne.objectif}, ${usd(campagne.budget_usd)} de pub.`}
      options={options}
      modifiable={campagne.etat === 'alancer'}
      retour={`/clients/${budget.client_id}/budgets/${budget.id}`}
    />
  )
}
