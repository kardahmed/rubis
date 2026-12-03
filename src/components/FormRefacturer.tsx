'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { refacturer } from '@/app/(app)/abonnements/actions'
import { dateFr } from '@/lib/calculs'
import { da, enDevise, lireCentimes, taux as virgule } from '@/lib/format'
import type { Devise } from '@/lib/types'
import { Champ, Icone, Message, classeBouton } from './ui'

type Ligne = { nom: string; devise: Devise; prix: number; echeance: string }
type Props = { ids: string[]; client: string; lignes: Ligne[]; tauxDefaut: number | null }

// Refacturer : une facture pour un client, au taux du dollar de ce jour, gardé sur la facture.
export function FormRefacturer({ ids, client, lignes, tauxDefaut }: Props) {
  const [etat, action, enCours] = useActionState(refacturer, {})
  const [saisie, setSaisie] = useState(etat.valeurs?.taux ?? (tauxDefaut ? virgule(tauxDefaut) : ''))
  const taux = lireCentimes(saisie)
  const dollars = lignes.some((l) => l.devise === 'USD')
  const enDa = (l: Ligne) => (l.devise === 'USD' ? (taux ? Math.round(l.prix * taux) : null) : Math.round(l.prix))
  const total = lignes.reduce((s, l) => s + (enDa(l) ?? 0), 0)
  // Période couverte : un an à partir de l'échéance.
  const fin = (d: string) => {
    const x = new Date(`${d}T00:00:00Z`)
    x.setUTCFullYear(x.getUTCFullYear() + 1)
    x.setUTCDate(x.getUTCDate() - 1)
    return x.toISOString().slice(0, 10)
  }

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Refacturer {client}</h1>
        <p className="sous">
          {lignes.length} élément{lignes.length > 1 ? 's' : ''} dans une seule facture, en DA.
        </p>
      </div>
      <form action={action}>
        {ids.map((id) => (
          <input key={id} type="hidden" name="ids" value={id} />
        ))}
        {dollars && (
          <div className="rangee">
            <Champ
              id="taux"
              label="Taux du dollar de cette facture (1 $ =)"
              unite="DA"
              droite
              inputMode="decimal"
              placeholder="À saisir"
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
            />
          </div>
        )}
        <div className="tableau serre bloc">
          <table>
            <thead>
              <tr>
                <th scope="col">Élément</th>
                <th scope="col">Période</th>
                <th scope="col" className="num">
                  Prix
                </th>
                <th scope="col" className="num">
                  En DA
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => (
                <tr key={i}>
                  <td>{l.nom}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    Du {dateFr(l.echeance)} au {dateFr(fin(l.echeance))}
                  </td>
                  <td className="num">{enDevise(l.prix, l.devise)}</td>
                  <td className="num fort">{enDa(l) !== null ? da(enDa(l) as number) : <span className="sous">—</span>}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total de la facture</td>
                <td />
                <td />
                <td className="num">{dollars && !taux ? '—' : da(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {dollars && (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Le taux et la période restent sur cette facture. Le prochain renouvellement te demandera le taux du moment.</span>
          </p>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/abonnements" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || (dollars && !taux)}>
            <Icone nom="coche" />
            Créer la facture
          </button>
        </div>
      </form>
    </>
  )
}
