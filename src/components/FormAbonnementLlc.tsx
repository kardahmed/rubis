'use client'

// Un abonnement de la LLC (31/12/2026) : son client, sa devise, sa prochaine échéance et ses éléments, chacun avec ce que le
// client paie par an et ce qu'il coûte à la LLC par an.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerAbonnementLlc, supprimerAbonnementLlc } from '@/app/(app)/llc/abonnements/actions'
import { lireCentimes, saisieCentimes } from '@/lib/format'
import { DEVISES_LLC, montantLlc, type AbonnementLlc, type ClientLlc, type DeviseLlc } from '@/lib/llc'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, classeBouton } from './ui'

type Ligne = { cle: number; nom: string; prix: string; cout: string }
type Props = { abonnement?: AbonnementLlc; clients: ClientLlc[]; echeanceDefaut: string; clientInitial?: string; depuis?: string }

function Formulaire({ abonnement, clients, echeanceDefaut, clientInitial, depuis }: Props) {
  const retour = depuis ? `/llc/clients/${depuis}?onglet=abonnements` : '/llc/abonnements'
  const [etat, action, enCours] = useActionState(enregistrerAbonnementLlc, {})
  const depart = clients.find((c) => c.id === (abonnement?.client_id ?? clientInitial))
  const [clientId, setClientId] = useState(etat.valeurs?.client_id ?? depart?.id ?? '')
  const [devise, setDevise] = useState<DeviseLlc>(abonnement?.devise ?? depart?.devise ?? 'USD')
  const premieres: Ligne[] = abonnement?.elements.length
    ? abonnement.elements.map((e, i) => ({ cle: i, nom: e.nom, prix: saisieCentimes(e.prix_an), cout: e.cout_an ? saisieCentimes(e.cout_an) : '' }))
    : [{ cle: 0, nom: '', prix: '', cout: '' }]
  const [lignes, setLignes] = useState<Ligne[]>(premieres)
  const [suivante, setSuivante] = useState(premieres.length)
  const changer = (cle: number, champ: 'nom' | 'prix' | 'cout', valeur: string) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))
  const somme = (champ: 'prix' | 'cout') => Math.round(lignes.reduce((t, l) => t + lireCentimes(l[champ]) * 100, 0)) / 100
  const prix = somme('prix')
  const cout = somme('cout')
  const unite = devise === 'EUR' ? '€' : '$'

  function choisirClient(id: string) {
    setClientId(id)
    const c = clients.find((x) => x.id === id)
    if (c && !abonnement) setDevise(c.devise)
  }

  return (
    <>
      <h1>{abonnement ? 'Modifier l’abonnement' : 'Ajouter un abonnement'}</h1>
      <form action={action}>
        {abonnement && <input type="hidden" name="id" value={abonnement.id} />}
        {depuis && <input type="hidden" name="depuis" value={depuis} />}
        <input type="hidden" name="elements" value={JSON.stringify(lignes.map(({ nom, prix, cout }) => ({ nom, prix, cout })))} />
        <div className="rangee">
          <div className="champ">
            <label htmlFor="client_id">Client</label>
            <select id="client_id" name="client_id" className="choix" value={clientId} onChange={(e) => choisirClient(e.target.value)} required>
              <option value="">Choisir un client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </div>
          <Champ id="echeance" label="Prochaine échéance" taille="court" type="date" defaultValue={etat.valeurs?.echeance ?? abonnement?.echeance ?? echeanceDefaut} required />
        </div>
        <div className="rangee">
          <fieldset className="champ">
            <legend>Devise</legend>
            <div className="segment controle">
              {DEVISES_LLC.map(([v, l]) => (
                <label key={v}>
                  <input type="radio" name="devise" value={v} checked={devise === v} onChange={() => setDevise(v)} />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="tableau serre bloc">
          <table style={{ minWidth: 620 }}>
            <thead>
              <tr>
                <th scope="col">Élément</th>
                <th scope="col" className="num" style={{ width: 160 }}>
                  Prix client par an ({unite})
                </th>
                <th scope="col" className="num" style={{ width: 150 }}>
                  Coût par an ({unite})
                </th>
                <th scope="col" aria-label="Retirer" style={{ width: 56 }} />
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.cle}>
                  <td>
                    <input className="saisie" aria-label="Élément" placeholder="Hébergement, nom de domaine…" maxLength={160} value={l.nom} onChange={(e) => changer(l.cle, 'nom', e.target.value)} />
                  </td>
                  <td>
                    <input className="saisie droite" aria-label={`Prix client par an, ${l.nom || 'élément'}`} inputMode="decimal" value={l.prix} onChange={(e) => changer(l.cle, 'prix', e.target.value)} />
                  </td>
                  <td>
                    <input className="saisie droite" aria-label={`Coût par an, ${l.nom || 'élément'}`} inputMode="decimal" value={l.cout} onChange={(e) => changer(l.cle, 'cout', e.target.value)} />
                  </td>
                  <td>
                    <button type="button" className="btn-icone" aria-label={`Retirer ${l.nom || 'l’élément'}`} title="Retirer" onClick={() => setLignes((x) => x.filter((y) => y.cle !== l.cle))}>
                      <Icone nom="corbeille" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total par an, marge {montantLlc(Math.round((prix - cout) * 100) / 100, devise)}</td>
                <td className="num">{montantLlc(prix, devise)}</td>
                <td className="num">{montantLlc(cout, devise)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="ajouts">
          <button
            type="button"
            className={classeBouton('nu', 'bas')}
            onClick={() => {
              setLignes((l) => [...l, { cle: suivante, nom: '', prix: '', cout: '' }])
              setSuivante((n) => n + 1)
            }}
          >
            <Icone nom="plus" />
            Ajouter un élément
          </button>
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || !clientId}>
            <Icone nom="coche" />
            Enregistrer l’abonnement
          </button>
        </div>
      </form>
      {abonnement && (
        <form action={supprimerAbonnementLlc}>
          <input type="hidden" name="id" value={abonnement.id} />
          {depuis && <input type="hidden" name="depuis" value={depuis} />}
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cet abonnement
          </button>
        </form>
      )}
    </>
  )
}

export function FormAbonnementLlc(props: Props) {
  if (props.abonnement) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
