'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { lierDepensesFacture } from '@/app/(app)/tresorerie/actions'
import { dateFr } from '@/lib/calculs'
import type { DepenseFacture } from '@/lib/donnees-tresorerie'
import { da } from '@/lib/format'
import { enDeviseCompte } from '@/lib/tresorerie'
import { Icone, Message, classeBouton } from './ui'

type Props = { facture: { id: string; numero: string; client_nom: string }; depenses: DepenseFacture[] }

// « Lier une dépense déjà saisie » (maquette validée le 06/12/2026) : une dépense notée dans la trésorerie sans choisir la facture
// la rejoint après coup. Elle garde sa date et son compte. Seules les dépenses sans facture sont proposées.
export function FormLierDepenses({ facture, depenses }: Props) {
  const [etat, action, enCours] = useActionState(lierDepensesFacture, {})
  const [mot, setMot] = useState('')
  const [cochees, setCochees] = useState<string[]>([])
  const filtre = mot.trim().toLowerCase()
  const visibles = depenses.filter((d) => !filtre || d.libelle.toLowerCase().includes(filtre) || d.compte_nom.toLowerCase().includes(filtre))
  const choisies = depenses.filter((d) => cochees.includes(d.id))
  const totalDa = choisies.reduce((t, d) => t + (d.montant_da ?? 0), 0)
  const basculer = (id: string) => setCochees((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Lier une dépense déjà saisie</h1>
        <p className="sous">
          À la facture {facture.numero}, {facture.client_nom}.
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="facture_id" value={facture.id} />
        {depenses.length === 0 ? (
          <p className="sous">Aucune dépense sans facture dans ta trésorerie.</p>
        ) : (
          <>
            <div className="recherche controle">
              <Icone nom="recherche" />
              <input type="search" aria-label="Chercher une dépense" placeholder="Chercher une dépense" value={mot} onChange={(e) => setMot(e.target.value)} />
            </div>
            <fieldset className="depenses-a-lier">
              <legend>Dépenses sans facture, les plus récentes d’abord</legend>
              {visibles.length === 0 && <p className="sous">Aucune dépense ne correspond.</p>}
              {visibles.map((d) => (
                <label key={d.id} className={cochees.includes(d.id) ? 'depense choisie' : 'depense'}>
                  <input type="checkbox" name="depenses" value={d.id} checked={cochees.includes(d.id)} onChange={() => basculer(d.id)} />
                  <span className="deux-lignes">
                    <span className="fort">{d.libelle || 'Dépense'}</span>
                    <span className="petit">
                      {dateFr(d.date)}
                      {d.compte_nom ? `, ${d.compte_nom}` : ''}
                    </span>
                  </span>
                  <span className="fort chiffre">{enDeviseCompte(d.montant, d.devise)}</span>
                </label>
              ))}
            </fieldset>
            {/* Une dépense cochée puis cachée par la recherche reste choisie : elle part avec les autres. */}
            {choisies
              .filter((d) => !visibles.includes(d))
              .map((d) => (
                <input key={d.id} type="hidden" name="depenses" value={d.id} />
              ))}
            <div className="encart">
              <span>
                {choisies.length} dépense{choisies.length > 1 ? 's' : ''} choisie{choisies.length > 1 ? 's' : ''}
              </span>
              <span className="fort">{da(totalDa)}</span>
            </div>
          </>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>La dépense garde sa date et son compte dans la trésorerie. Elle compte maintenant dans ce que cette facture te rapporte. Les dépenses déjà liées à une facture ne sont pas dans cette liste.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/factures/${facture.id}`} className={classeBouton()}>
            Annuler
          </Link>
          {depenses.length > 0 && (
            <button type="submit" className={classeBouton('principal')} disabled={enCours || choisies.length === 0}>
              <Icone nom="coche" />
              Lier à la facture
            </button>
          )}
        </div>
      </form>
    </>
  )
}
