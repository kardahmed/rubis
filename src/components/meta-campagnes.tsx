import type { TotauxMeta } from '@/lib/donnees-campagnes-meta'
import { nombre } from '@/lib/format'
import { ICONE_DIFFUSION, coutParResultat, decimal, diffusionMeta, enDollarsSiPossible, repetition, resultatMeta } from '@/lib/meta-libelles'
import { Pastille } from './pastilles'

// Les colonnes de chiffres d'une ligne lue chez Meta, les mêmes pour une campagne, un ad set ou une pub.

const VIDE = <span className="sous">—</span>

export function EnTetesChiffres() {
  return (
    <>
      <th scope="col" className="num">
        Résultats
      </th>
      <th scope="col" className="num">
        Couverture
      </th>
      <th scope="col" className="num">
        Impressions
      </th>
      <th scope="col" className="num">
        Répétition
      </th>
      <th scope="col" className="num">
        Dépensé
      </th>
      <th scope="col" className="num">
        Coût par résultat
      </th>
    </>
  )
}

export function Chiffres({ totaux, devise, valeur }: { totaux: TotauxMeta | null; devise: string; valeur: number | null }) {
  if (!totaux || (totaux.impressions === 0 && totaux.depense === 0)) {
    return (
      <>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
      </>
    )
  }
  const rep = repetition(totaux.impressions, totaux.couverture)
  const depense = enDollarsSiPossible(totaux.depense, devise, valeur)
  const cout = coutParResultat(totaux.depense, totaux.resultats, totaux.resultat_type, devise, valeur)
  return (
    <>
      <td className="num">
        {totaux.resultats === null ? (
          VIDE
        ) : (
          <div className="deux-lignes">
            <span className="fort">{nombre(totaux.resultats)}</span>
            <span className="petit">{resultatMeta(totaux.resultat_type)}</span>
          </div>
        )}
      </td>
      <td className="num">{totaux.couverture ? nombre(totaux.couverture) : VIDE}</td>
      <td className="num">{nombre(totaux.impressions)}</td>
      <td className="num">{rep === null ? VIDE : decimal(rep)}</td>
      <td className="num">
        <div className="deux-lignes">
          <span className="fort">{depense.dit}</span>
          {depense.dessous && <span className="petit">{depense.dessous}</span>}
        </div>
      </td>
      <td className="num">
        {cout ? (
          <div className="deux-lignes">
            <span>{cout.dit}</span>
            {cout.dessous && <span className="petit">{cout.dessous}</span>}
          </div>
        ) : (
          VIDE
        )}
      </td>
    </>
  )
}

export function Diffusion({ etat, masculin, finie, muette }: { etat: string; masculin?: boolean; finie?: boolean; muette?: boolean }) {
  const d = diffusionMeta(etat, { masculin, finie, muette })
  return (
    <Pastille genre={d.ton} icone={ICONE_DIFFUSION[d.ton]}>
      {d.label}
    </Pastille>
  )
}
