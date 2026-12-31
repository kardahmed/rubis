'use client'

// Attribuer des campagnes de Meta à un client de la LLC (30/12/2026) : les campagnes de 2026 de tous les comptes pub, les siennes
// cochées. Une campagne cochée qui est ailleurs vient chez lui ; une décochée le quitte.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { attribuerCampagnesLlc } from '@/app/(app)/llc/actions'
import { dateFr } from '@/lib/calculs'
import type { ChoixCampagneLlc } from '@/lib/donnees-llc-campagnes'
import { ANeuf } from './ANeuf'
import { Icone, Message, classeBouton } from './ui'

const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

function Choix({ client, choix }: { client: { id: string; nom: string }; choix: ChoixCampagneLlc[] }) {
  const [etat, action, enCours] = useActionState(attribuerCampagnesLlc, {})
  const [cherche, setCherche] = useState('')
  const q = normal(cherche.trim())
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Attribuer des campagnes</h1>
        <p className="sous">{client.nom}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="client_id" value={client.id} />
        <input type="search" className="saisie" value={cherche} onChange={(e) => setCherche(e.target.value)} placeholder="Chercher une campagne ou un compte pub" aria-label="Chercher une campagne" maxLength={120} />
        <div className="tableau bloc pj-defile" style={{ margin: 0 }}>
          <table style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th scope="col" aria-label="Choisie" />
                <th scope="col">Campagne</th>
                <th scope="col">Compte pub</th>
                <th scope="col">Début</th>
                <th scope="col">Attribuée à</th>
              </tr>
            </thead>
            <tbody>
              {choix.map((c) => (
                <tr key={c.id} hidden={Boolean(q) && !normal(`${c.nom} ${c.compte}`).includes(q)}>
                  <td>
                    <input type="checkbox" name="meta" value={c.id} defaultChecked={c.coche} disabled={c.bloquee} aria-label={c.nom} />
                  </td>
                  <td className="fort">{c.nom}</td>
                  <td>{c.compte}</td>
                  <td>{dateFr(c.date)}</td>
                  <td>{c.coche ? client.nom : c.chez || <span className="sous">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/llc/clients/${client.id}?onglet=campagnes`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer
          </button>
        </div>
      </form>
    </>
  )
}

export function ChoixCampagnesLlc(props: { client: { id: string; nom: string }; choix: ChoixCampagneLlc[] }) {
  return (
    <ANeuf>
      <Choix {...props} />
    </ANeuf>
  )
}
