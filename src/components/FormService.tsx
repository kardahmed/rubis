'use client'

import { useActionState, useState } from 'react'
import { enregistrerService } from '@/app/(app)/services/actions'
import { nombre } from '@/lib/format'
import type { Service } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { TableElements, type ElementSaisi } from './Elements'
import { Champ, Entete, Icone, Message, Segment, classeBouton } from './ui'

function Formulaire({ service }: { service?: Service }) {
  const [etat, action, enCours] = useActionState(enregistrerService, {})
  const [lignes, setLignes] = useState<ElementSaisi[]>(() =>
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
  const ajouter = () => {
    setLignes((l) => [...l, { cle: suivante, nom: '', prix: '', cout: '' }])
    setSuivante((n) => n + 1)
  }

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
        <TableElements lignes={lignes} modifier={setLignes} ajouter={ajouter} />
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
