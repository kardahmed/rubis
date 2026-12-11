'use client'

import { useActionState, useState } from 'react'
import { enregistrerService } from '@/app/(app)/services/actions'
import { nombre } from '@/lib/format'
import { activiteDuCode, prochainCode } from '@/lib/codes-services'
import type { Activite, Service } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { TableElements, type ElementSaisi } from './Elements'
import { Champ, Entete, Icone, Message, Segment, classeBouton } from './ui'

type Props = { service?: Service; activites: Activite[]; codes: string[] }

function Formulaire({ service, activites, codes }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerService, {})
  // L'activité choisie donne le code : le prochain numéro libre, modifiable (maquette validée le 10/12/2026).
  const codeInitial = etat.valeurs?.code ?? service?.code ?? (activites[0] ? prochainCode(activites[0].code, codes) : '')
  const [code, setCode] = useState(codeInitial)
  const activite = activiteDuCode(code)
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
          <div className="champ" style={{ flex: '1 1 320px' }}>
            <label htmlFor="activite">Activité</label>
            <select
              id="activite"
              className="choix"
              value={activite}
              onChange={(e) => setCode(service && activiteDuCode(service.code) === e.target.value ? service.code : prochainCode(e.target.value, codes))}
            >
              {!activites.some((a) => a.code === activite) && <option value={activite}>Choisis une activité</option>}
              {activites.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.code} · {a.nom}
                </option>
              ))}
            </select>
            <span className="petit">Une seule activité par service.</span>
          </div>
          <div className="champ" style={{ flex: '0 1 180px' }}>
            <label htmlFor="code">Code</label>
            <input id="code" name="code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} inputMode="numeric" required />
            <span className="petit">Le prochain numéro libre. Tu peux le changer.</span>
          </div>
        </div>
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
export function FormService(props: Props) {
  if (props.service) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
