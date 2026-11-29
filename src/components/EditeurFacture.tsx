'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { creerFacture } from '@/app/(app)/factures/actions'
import { ajouterJours, calculerLigne, totaux } from '@/lib/calculs'
import { da } from '@/lib/format'
import type { Client, Devis, Service } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { AjoutServices, TableLignes, depuisService, versSaisie, type LigneSaisie } from './Lignes'
import { Champ, Entete, Icone, Message, classeBouton } from './ui'

type Props = {
  clients: Client[]
  services: Service[]
  defauts: { delai_jours: number; mention_tva: string }
  jour: string
  // Devis accepté dont la facture reprend le client et les lignes.
  devis?: Devis
  clientInitial?: string
}

function Editeur({ clients, services, defauts, jour, devis, clientInitial }: Props) {
  const [etat, action, enCours] = useActionState(creerFacture, {})
  const [clientId, setClientId] = useState(devis?.client_id ?? clientInitial ?? '')
  const [date, setDate] = useState(jour)
  const [echeance, setEcheance] = useState(ajouterJours(jour, defauts.delai_jours))
  const [lignes, setLignes] = useState<LigneSaisie[]>(() => versSaisie(devis?.lignes ?? []))
  const [suivante, setSuivante] = useState(lignes.length)

  const client = clients.find((c) => c.id === clientId)
  const t = totaux(lignes.map(calculerLigne))
  const donnees = JSON.stringify({
    client_id: clientId,
    devis_id: devis?.id ?? '',
    date,
    echeance,
    objet: lignes[0]?.designation ?? '',
    mention_tva: devis?.mention_tva || defauts.mention_tva,
    lignes: lignes.map(({ service_id, designation, description, quantite, unite, prix, remise }) => ({ service_id, designation, description, quantite, unite, prix, remise })),
  })

  return (
    <form action={action} className="pile" style={{ gap: 24 }}>
      <input type="hidden" name="donnees" value={donnees} />
      <Entete
        retour={devis ? { href: `/devis/${devis.id}`, label: `Devis ${devis.numero}` } : { href: '/factures', label: 'Factures' }}
        titre="Nouvelle facture"
        sous={
          devis
            ? `D’après le devis ${devis.numero}. Elle prend son numéro à l’enregistrement et ne se modifie plus ensuite.`
            : 'Elle prend son numéro à l’enregistrement et ne se modifie plus ensuite.'
        }
        actions={
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Créer la facture
          </button>
        }
      />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}

      <div className="colonnes">
        <div className="principal-col">
          <section className="pile">
            <h2>Client et dates</h2>
            {clients.length === 0 ? (
              <div className="bloc vide">
                <p>Il faut d’abord un client pour créer une facture.</p>
                <Link href="/clients/nouveau" className={classeBouton()}>
                  <Icone nom="plus" />
                  Nouveau client
                </Link>
              </div>
            ) : devis && client ? (
              <div className="bloc carte-client">
                <div className="deux-lignes">
                  <span className="fort">{client.nom}</span>
                  <span className="petit">{[client.contact, client.adresse].filter(Boolean).join(', ')}</span>
                </div>
              </div>
            ) : (
              <select className="choix" aria-label="Client de la facture" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">Choisir un client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            )}
            <div className="rangee">
              <Champ id="date" label="Date de la facture" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <Champ id="echeance" label="Échéance" type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
            </div>
          </section>

          <section className="pile">
            <h2>Lignes</h2>
            <TableLignes
              lignes={lignes}
              changer={(cle, champ, valeur) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))}
              retirer={(cle) => setLignes((l) => l.filter((x) => x.cle !== cle))}
            />
            <AjoutServices
              services={services}
              pris={lignes.map((l) => l.service_id)}
              ajouter={(s) => {
                setLignes((l) => [...l, depuisService(s, suivante)])
                setSuivante((n) => n + 1)
              }}
            />
          </section>
        </div>

        <aside className="cote" aria-label="Total de la facture">
          <div className="tuile">
            <div className="deux-lignes">
              <span className="chiffre-titre">Total de la facture</span>
              <span className="chiffre-grand">{da(t.total)}</span>
              <span className="petit">TVA non applicable</span>
            </div>
            <hr />
            <div className="cle-valeur">
              <span>Sous-total</span>
              <span>{da(t.brut)}</span>
            </div>
            <div className="cle-valeur">
              <span>Remises</span>
              <span>{t.remise ? `− ${da(t.remise)}` : da(0)}</span>
            </div>
          </div>
          <p className="note">Un paiement en espèces ajoute le droit de timbre au moment où tu l’enregistres.</p>
        </aside>
      </div>
    </form>
  )
}

// Le formulaire repart de zéro après la création.
export function EditeurFacture(props: Props) {
  return (
    <ANeuf>
      <Editeur {...props} />
    </ANeuf>
  )
}
