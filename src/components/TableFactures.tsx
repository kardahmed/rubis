'use client'

import Link from 'next/link'
import { useState } from 'react'
import { dateFr, type EtatFacture } from '@/lib/calculs'
import { da } from '@/lib/format'
import { PastilleFacture } from './pastilles'
import { Icone, classeBouton } from './ui'

export type LigneFacture = {
  id: string
  numero: string | null
  etat: EtatFacture
  retard: number
  devis_numero: string | null
  tranche: number | null
  tranches: number | null
  client_nom: string
  date: string
  echeance: string
  total: number
  paye: number
  reste: number
}

// Liste des factures : on coche des factures pour les télécharger dans un seul PDF.
// Les brouillons n'ont pas de case : sans numéro, ils n'ont pas de PDF.
export function TableFactures({ lignes }: { lignes: LigneFacture[] }) {
  const cochables = lignes.filter((f) => f.etat !== 'brouillon')
  const [choisies, setChoisies] = useState<string[]>([])
  const tout = cochables.length > 0 && choisies.length === cochables.length
  const basculer = (id: string) => setChoisies((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  // Dans l'ordre de la liste.
  const ordre = cochables.filter((f) => choisies.includes(f.id))
  const total = ordre.reduce((a, f) => a + f.total, 0)

  return (
    <>
      {ordre.length > 0 && (
        <div className="barre-choix table-large" role="region" aria-label="Factures choisies">
          <div className="ligne">
            <Icone nom="coche" />
            <span className="fort">
              {ordre.length} facture{ordre.length > 1 ? 's' : ''} choisie{ordre.length > 1 ? 's' : ''}
            </span>
            <span className="petit">{da(total)} au total</span>
          </div>
          <div className="ligne">
            <button type="button" className={classeBouton('nu')} onClick={() => setChoisies([])}>
              Tout décocher
            </button>
            <a href={`/factures/pdf?ids=${ordre.map((f) => f.id).join(',')}`} target="_blank" rel="noreferrer" className={classeBouton('principal')}>
              <Icone nom="telecharger" />
              Télécharger en un PDF
            </a>
          </div>
        </div>
      )}
      {/* Sur téléphone : une liste lisible d'un coup d'œil. */}
      <div className="liste-mobile bloc">
        {lignes.map((f) => (
          <Link key={f.id} href={`/factures/${f.id}`}>
            <span className="deux-lignes">
              <span className="fort">{f.numero ?? 'Sans numéro'}</span>
              <span className="petit">{f.client_nom}</span>
            </span>
            <span className="droite">
              <span className="fort">{da(f.etat === 'brouillon' || f.reste === 0 ? f.total : f.reste)}</span>
              <PastilleFacture etat={f.etat} retard={f.retard} />
            </span>
          </Link>
        ))}
      </div>
      <div className="tableau bloc table-large">
        <table style={{ minWidth: 1030 }}>
          <thead>
            <tr>
              <th scope="col" className="case">
                <input
                  type="checkbox"
                  aria-label="Cocher toutes les factures affichées"
                  checked={tout}
                  disabled={!cochables.length}
                  onChange={() => setChoisies(tout ? [] : cochables.map((f) => f.id))}
                />
              </th>
              <th scope="col">N°</th>
              <th scope="col">Client</th>
              <th scope="col">Date</th>
              <th scope="col">Échéance</th>
              <th scope="col" className="num">
                Montant
              </th>
              <th scope="col" className="num">
                Payé
              </th>
              <th scope="col" className="num">
                Reste à payer
              </th>
              <th scope="col">État</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((f) => (
              <tr key={f.id} aria-selected={choisies.includes(f.id) || undefined}>
                <td className="case">
                  {f.etat !== 'brouillon' && (
                    <input type="checkbox" aria-label={`Choisir ${f.numero}`} checked={choisies.includes(f.id)} onChange={() => basculer(f.id)} />
                  )}
                </td>
                <td>
                  {f.etat === 'brouillon' ? (
                    <div className="deux-lignes">
                      <Link href={`/factures/${f.id}`} className="fort">
                        Sans numéro
                      </Link>
                      {f.devis_numero && (
                        <span className="petit">
                          {(f.tranches ?? 1) > 1 ? `Tranche ${f.tranche} sur ${f.tranches}, ${f.devis_numero}` : `Devis ${f.devis_numero}`}
                        </span>
                      )}
                    </div>
                  ) : (
                    <Link href={`/factures/${f.id}`} className="numero">
                      {f.numero}
                    </Link>
                  )}
                </td>
                <td className="fort">{f.client_nom}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.date)}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.echeance)}</td>
                <td className="num">{da(f.total)}</td>
                {f.etat === 'brouillon' ? (
                  <>
                    <td className="num sous">—</td>
                    <td className="num sous">—</td>
                  </>
                ) : (
                  <>
                    <td className={f.paye ? 'num' : 'num sous'}>{da(f.paye)}</td>
                    <td className={f.reste ? 'num fort' : 'num sous'}>{da(f.reste)}</td>
                  </>
                )}
                <td>
                  <PastilleFacture etat={f.etat} retard={f.retard} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
