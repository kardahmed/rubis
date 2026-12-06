'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { refacturer } from '@/app/(app)/abonnements/actions'
import { dateFr, lireRemise } from '@/lib/calculs'
import { da, enDevise, lireCentimes, taux as virgule } from '@/lib/format'
import type { Projet } from '@/lib/projets'
import type { Devise, ModePaiement } from '@/lib/types'
import { ChoixProjet } from './FormsProjets'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

// `fixe` : prix saisi à la main sur l'abonnement ; sinon il se calcule (achat + frais de transaction + marge sur l'achat).
type Ligne = { id: string; n: number; nom: string; devise: Devise; prix: number; achat: number; transaction: number; fixe: boolean; echeance: string }
type Props = { ids: string[]; client: string; lignes: Ligne[]; tauxDefaut: number | null; margeDefaut: number; modeDefaut: ModePaiement; projets: Projet[] }

// Refacturer : une facture pour un client, au taux du dollar de ce jour (gardé sur la facture) et avec la marge choisie.
export function FormRefacturer({ ids, client, lignes, tauxDefaut, margeDefaut, modeDefaut, projets }: Props) {
  const [etat, action, enCours] = useActionState(refacturer, {})
  const [saisie, setSaisie] = useState(etat.valeurs?.taux ?? (tauxDefaut ? virgule(tauxDefaut) : ''))
  const taux = lireCentimes(saisie)
  const dollars = lignes.some((l) => l.devise === 'USD')
  // La marge de cette facture : celle de « Mes informations » proposée, modifiable ; elle ne touche que les prix calculés.
  const [saisieMarge, setSaisieMarge] = useState(etat.valeurs?.marge ?? virgule(margeDefaut))
  const marge = Math.max(0, Number(saisieMarge.replace(/\s/g, '').replace(',', '.')) || 0)
  const calcules = lignes.some((l) => !l.fixe)
  const prixDe = (l: Ligne) => (l.fixe ? l.prix : l.achat + l.transaction + Math.round(l.achat * marge) / 100)
  const enDa = (l: Ligne) => (l.devise === 'USD' ? (taux ? Math.round(prixDe(l) * taux) : null) : Math.round(prixDe(l)))
  // Une remise par élément, comme sur une facture : « 10 % » ou « 1 000 » (en DA), jamais plus que le montant.
  const [remises, setRemises] = useState<string[]>(() => lignes.map(() => ''))
  const remiseDe = (l: Ligne, i: number) => {
    const brut = enDa(l)
    const { type, valeur } = lireRemise(remises[i] ?? '')
    if (brut === null || !type) return 0
    return type === 'pct' ? Math.round((brut * valeur) / 100) : Math.min(valeur, brut)
  }
  const netDe = (l: Ligne, i: number) => (enDa(l) === null ? null : (enDa(l) as number) - remiseDe(l, i))
  const total = lignes.reduce((s, l, i) => s + (netDe(l, i) ?? 0), 0)
  const aEnvoyer = lignes.flatMap((l, i) => {
    const { type, valeur } = lireRemise(remises[i] ?? '')
    return type ? [{ id: l.id, n: l.n, type, valeur }] : []
  })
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
        <input type="hidden" name="remises" value={JSON.stringify(aEnvoyer)} />
        {(dollars || calcules) && (
          <div className="rangee">
            {dollars && (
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
            )}
            {calcules && (
              <Champ
                id="marge"
                label="Marge de cette facture"
                unite="%"
                droite
                inputMode="decimal"
                maxLength={6}
                value={saisieMarge}
                onChange={(e) => setSaisieMarge(e.target.value.replace(/[^\d\s,.]/g, ''))}
              />
            )}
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
                  Remise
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
                  <td className="num">
                    {l.fixe ? (
                      <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                        <span>{enDevise(l.prix, l.devise)}</span>
                        <span className="petit">Prix fixé</span>
                      </div>
                    ) : (
                      enDevise(prixDe(l), l.devise)
                    )}
                  </td>
                  <td className="num">
                    <input
                      className="saisie droite"
                      style={{ width: 120, height: 38 }}
                      aria-label={`Remise sur ${l.nom}`}
                      placeholder="% ou DA"
                      maxLength={12}
                      value={remises[i] ?? ''}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^\d\s%,.]/g, '')
                        setRemises((r) => r.map((x, j) => (j === i ? v : x)))
                      }}
                    />
                  </td>
                  <td className="num fort">
                    {netDe(l, i) !== null ? (
                      <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                        <span>{da(netDe(l, i) as number)}</span>
                        {remiseDe(l, i) > 0 && <span className="petit">sur {da(enDa(l) as number)}</span>}
                      </div>
                    ) : (
                      <span className="sous">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total de la facture</td>
                <td />
                <td />
                <td />
                <td className="num">{dollars && !taux ? '—' : da(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <Segment
          nom="mode_paiement"
          label="Mode de paiement"
          options={[
            ['virement', 'Virement'],
            ['cheque', 'Chèque'],
            ['especes', 'Espèces'],
          ]}
          valeur={etat.valeurs?.mode_paiement ?? modeDefaut}
        />
        {projets.length > 1 && (
          <div className="rangee">
            <ChoixProjet projets={projets} valeur={etat.valeurs?.projet_id} />
          </div>
        )}
        {/* Depuis le 06/12/2026, la facture s'ouvre en brouillon : on y ajoute un autre service (une maintenance…) avant de la valider. */}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>
            La facture s’ouvre en brouillon : tu peux y ajouter un autre service, puis la valider.{' '}
            {calcules ? 'Prix = achat + frais de transaction + marge sur l’achat. ' : ''}
            {dollars ? 'Le taux et la période restent sur cette facture. Le prochain renouvellement te demandera le taux du moment.' : 'La période reste sur cette facture.'}
          </span>
        </p>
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
