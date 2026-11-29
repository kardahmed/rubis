'use client'

import { useActionState, useState } from 'react'
import { enregistrerService } from '@/app/(app)/services/actions'
import { da, lireMontant, nombre } from '@/lib/format'
import type { Service } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Entete, Icone, Message, Segment, classeBouton } from './ui'

type Ligne = { cle: number; nom: string; prix: string; cout: string }

function Formulaire({ service }: { service?: Service }) {
  const [etat, action, enCours] = useActionState(enregistrerService, {})
  const [lignes, setLignes] = useState<Ligne[]>(() =>
    (service?.service_elements ?? []).map((e, i) => ({
      cle: i,
      nom: e.nom,
      prix: nombre(e.prix_an),
      cout: nombre(e.cout_an),
    })),
  )
  const [suivante, setSuivante] = useState(lignes.length)

  const v = (cle: 'nom' | 'description' | 'facturation') => etat.valeurs?.[cle] ?? service?.[cle] ?? ''
  const prix = etat.valeurs?.prix ?? (service ? nombre(service.prix) : '')
  const changer = (cle: number, champ: 'nom' | 'prix' | 'cout', valeur: string) =>
    setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))
  const ajouter = () => {
    setLignes((l) => [...l, { cle: suivante, nom: '', prix: '', cout: '' }])
    setSuivante((n) => n + 1)
  }
  const totalPrix = lignes.reduce((a, l) => a + lireMontant(l.prix), 0)
  const totalCout = lignes.reduce((a, l) => a + lireMontant(l.cout), 0)

  return (
    <form action={action} className="pile" style={{ gap: 24 }}>
      <Entete
        retour={{ href: '/services', label: 'Services' }}
        titre={service ? service.nom : 'Nouveau service'}
        sous="Service du catalogue"
        actions={
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer
          </button>
        }
      />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {service && <input type="hidden" name="id" value={service.id} />}
      <input
        type="hidden"
        name="elements"
        value={JSON.stringify(lignes.map(({ nom, prix, cout }) => ({ nom, prix, cout })))}
      />

      <section className="section colonne">
        <h2>Service</h2>
        <div className="rangee">
          <Champ id="nom" label="Nom du service" taille="moyen" defaultValue={v('nom')} maxLength={160} required />
          <Champ id="prix" label="Prix (DA)" taille="court" inputMode="numeric" droite defaultValue={prix} />
          <Segment
            nom="facturation"
            label="Facturation"
            options={[
              ['forfait', 'Forfait'],
              ['mois', 'Par mois'],
            ]}
            valeur={v('facturation') || 'forfait'}
          />
        </div>
        <div className="rangee">
          <Champ
            id="description"
            label="Description affichée sur le devis"
            taille="plein"
            defaultValue={v('description')}
            maxLength={300}
          />
        </div>
      </section>

      <section className="section colonne">
        <div className="pile" style={{ gap: 6 }}>
          <h2>Éléments annuels</h2>
          <p className="sous" style={{ maxWidth: '68ch' }}>
            Ils s’ajoutent au devis avec ce service. Le client les paie ensuite chaque année, et chaque échéance
            apparaît dans Abonnements.
          </p>
        </div>
        {lignes.length > 0 && (
          <div className="tableau serre bloc">
            <table style={{ minWidth: 820 }}>
              <thead>
                <tr>
                  <th scope="col">Élément</th>
                  <th scope="col" className="num" style={{ width: 210 }}>
                    Prix client par an (DA)
                  </th>
                  <th scope="col" className="num" style={{ width: 190 }}>
                    Coût par an (DA)
                  </th>
                  <th scope="col" className="num" style={{ width: 150 }}>
                    Marge par an
                  </th>
                  <th scope="col" aria-label="Retirer" style={{ width: 60 }} />
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.cle}>
                    <td>
                      <input
                        className="saisie"
                        style={{ minWidth: 220 }}
                        aria-label="Élément"
                        placeholder="Hébergement, nom de domaine, boîtes e-mail…"
                        value={l.nom}
                        maxLength={120}
                        onChange={(e) => changer(l.cle, 'nom', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className="saisie droite"
                        aria-label={`Prix client par an, ${l.nom || 'élément'}`}
                        inputMode="numeric"
                        value={l.prix}
                        onChange={(e) => changer(l.cle, 'prix', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className="saisie droite"
                        aria-label={`Coût par an, ${l.nom || 'élément'}`}
                        inputMode="numeric"
                        value={l.cout}
                        onChange={(e) => changer(l.cle, 'cout', e.target.value)}
                      />
                    </td>
                    <td className="num marge">{da(lireMontant(l.prix) - lireMontant(l.cout))}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-icone"
                        aria-label={`Retirer ${l.nom || 'cet élément'}`}
                        onClick={() => setLignes((liste) => liste.filter((x) => x.cle !== l.cle))}
                      >
                        <Icone nom="croix" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total par an</td>
                  <td className="num">{da(totalPrix)}</td>
                  <td className="num">{da(totalCout)}</td>
                  <td className="num marge">{da(totalPrix - totalCout)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div>
          <button type="button" className={classeBouton()} onClick={ajouter}>
            <Icone nom="plus" />
            Ajouter un élément annuel
          </button>
        </div>
      </section>
    </form>
  )
}

// Nouveau service : le formulaire repart de zéro après chaque enregistrement.
export function FormService({ service }: { service?: Service }) {
  if (service) return <Formulaire service={service} />
  return (
    <ANeuf>
      <Formulaire />
    </ANeuf>
  )
}
