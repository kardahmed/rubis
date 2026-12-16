'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { da, nombre } from '@/lib/format'
import { coutPar, moisCourt, nomMois, retour as retourDe } from '@/lib/resultats-reels'
import type { Etat } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Message, classeBouton } from './ui'

// Résultats réels (ligne 8, maquettes validées le 15/12/2026) : les rendez-vous, les ventes et le chiffre d'affaires d'un mois.
// La même fenêtre pour moi (dans le plan média) et pour le client (dans son espace, au « vous »).

type MoisSaisi = { mois: string; consomme: number; rendez_vous: number | null; ventes: number | null; chiffre_affaires: number | null }
type Props = {
  action: (etat: Etat, formData: FormData) => Promise<Etat>
  vous: boolean
  budget: { id: string; nom: string; client_id?: string; client?: string }
  // Les mois qui peuvent se saisir, le plus récent d'abord, et celui qui s'ouvre.
  mois: MoisSaisi[]
  choisi: string
  retour: string
}

const chiffres = (v: string) => {
  const n = parseInt(v.replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) ? n : null
}
const ecrire = (n: number | null) => (n === null ? '' : nombre(n))

function Formulaire({ action, vous, budget, mois, choisi, retour }: Props) {
  const [etat, envoyer, enCours] = useActionState(action, {})
  const [quel, setQuel] = useState(etat.valeurs?.mois ?? choisi)
  const courant = mois.find((m) => m.mois === quel) ?? mois[0]
  const depart = (m: MoisSaisi) => ({ rdv: ecrire(m.rendez_vous), ventes: ecrire(m.ventes), chiffre: ecrire(m.chiffre_affaires) })
  const [saisi, setSaisi] = useState(() => (etat.valeurs ? { rdv: etat.valeurs.rendez_vous ?? '', ventes: etat.valeurs.ventes ?? '', chiffre: etat.valeurs.chiffre ?? '' } : depart(courant)))
  const changerMois = (m: string) => {
    setQuel(m)
    setSaisi(depart(mois.find((x) => x.mois === m) ?? courant))
  }
  const ventes = chiffres(saisi.ventes)
  const chiffre = chiffres(saisi.chiffre)
  const parVente = coutPar(courant.consomme, ventes)
  const pourUn = retourDe(courant.consomme, chiffre)
  return (
    <>
      <div>
        <h1>{vous ? `Vos résultats de ${moisCourt(courant.mois)}` : `Résultats de ${moisCourt(courant.mois)}`}</h1>
        <p className="sous">
          {vous ? `${budget.nom}. Dites-nous ce que la publicité vous a rapporté ce mois-ci.` : `${budget.nom}, ${budget.client ?? ''}. Ce que la pub a rapporté au client ce mois-ci.`}
        </p>
      </div>
      <form action={envoyer} className="pile">
        <input type="hidden" name="budget" value={budget.id} />
        {budget.client_id && <input type="hidden" name="client" value={budget.client_id} />}
        {mois.length > 1 ? (
          <div className="champ">
            <label htmlFor="mois">Mois</label>
            <select id="mois" name="mois" className="choix" value={courant.mois} onChange={(e) => changerMois(e.target.value)}>
              {mois.map((m) => (
                <option key={m.mois} value={m.mois}>
                  {nomMois(m.mois)}
                  {m.rendez_vous !== null ? ' · déjà saisi' : ''}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <input type="hidden" name="mois" value={courant.mois} />
        )}
        <Champ id="rendez_vous" label="Rendez-vous obtenus" inputMode="numeric" maxLength={9} value={saisi.rdv} onChange={(e) => setSaisi({ ...saisi, rdv: e.target.value })} />
        <Champ id="ventes" label="Ventes conclues" inputMode="numeric" maxLength={9} value={saisi.ventes} onChange={(e) => setSaisi({ ...saisi, ventes: e.target.value })} />
        <div className="pile" style={{ gap: 6 }}>
          <Champ id="chiffre" label="Chiffre d’affaires de ces ventes" droite unite="DA" inputMode="numeric" maxLength={22} value={saisi.chiffre} onChange={(e) => setSaisi({ ...saisi, chiffre: e.target.value })} />
          <span className="petit">{vous ? 'Le montant des ventes signées, pas votre bénéfice.' : 'Le montant des ventes signées, pas son bénéfice.'}</span>
        </div>
        <div className="reels-recap">
          <div className="ligne entre">
            <span className="sous">Budget consommé ce mois-ci</span>
            <b>{da(courant.consomme)}</b>
          </div>
          <div className="ligne entre">
            <span className="sous">Coût par vente</span>
            <b>{parVente === null ? '—' : da(parVente)}</b>
          </div>
          <div className="ligne entre">
            <span className="sous">Pour 1 DA de publicité</span>
            <b>{pourUn === null ? '—' : `${da(pourUn)} de ventes`}</b>
          </div>
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            Enregistrer
          </button>
        </div>
      </form>
    </>
  )
}

export function FormResultats(props: Props) {
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
