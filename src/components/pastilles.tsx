import type { ReactNode } from 'react'
import type { EtatFacture } from '@/lib/calculs'
import type { EtatDemandeSite } from '@/lib/demandes-site'
import type { StatutDevis } from '@/lib/types'
import { Icone, type NomIcone } from './ui'

// Pastilles d'état : capsule de 28 px, icône puis libellé. L'état ne passe jamais par la couleur seule.
type Genre = 'ok' | 'attention' | 'alerte' | 'neutre' | 'discret'

export function Pastille({ genre, icone, children }: { genre: Genre; icone: NomIcone; children: ReactNode }) {
  return (
    <span className={`pastille ${genre}`}>
      <Icone nom={icone} taille={14} />
      {children}
    </span>
  )
}

export function PastilleDevis({ statut }: { statut: StatutDevis }) {
  if (statut === 'accepte') return <Pastille genre="ok" icone="coche">Accepté</Pastille>
  if (statut === 'envoye') return <Pastille genre="neutre" icone="envoi">Envoyé</Pastille>
  if (statut === 'negociation') return <Pastille genre="attention" icone="bulle">En négociation</Pastille>
  if (statut === 'refuse') return <Pastille genre="discret" icone="croix">Refusé</Pastille>
  return <Pastille genre="discret" icone="crayon">Brouillon</Pastille>
}

export function PastilleDemandeSite({ etat }: { etat: EtatDemandeSite }) {
  if (etat === 'client') return <Pastille genre="ok" icone="coche">Devenue client</Pastille>
  if (etat === 'contactee') return <Pastille genre="neutre" icone="bulle">Contactée</Pastille>
  if (etat === 'sans_suite') return <Pastille genre="discret" icone="croix">Sans suite</Pastille>
  return <Pastille genre="attention" icone="cloche">Nouvelle</Pastille>
}

const jours = (n: number) => `${n} jour${n > 1 ? 's' : ''}`

export function PastilleFacture({ etat, retard = 0 }: { etat: EtatFacture; retard?: number }) {
  if (etat === 'brouillon') return <Pastille genre="discret" icone="crayon">Brouillon</Pastille>
  if (etat === 'annulee') return <Pastille genre="discret" icone="croix">Annulée par avoir</Pastille>
  if (etat === 'payee') return <Pastille genre="ok" icone="coche">Payée</Pastille>
  if (etat === 'partielle') return <Pastille genre="attention" icone="demi">Partielle</Pastille>
  if (etat === 'retard') return <Pastille genre="alerte" icone="alerte">En retard de {jours(retard)}</Pastille>
  return <Pastille genre="discret" icone="horloge">Non payée</Pastille>
}

// Échéance d'un abonnement : en retard, proche (dans la fenêtre d'alerte) ou à jour.
export function PastilleEcheance({ dans, alerte }: { dans: number; alerte: number }) {
  if (dans < 0) return <Pastille genre="alerte" icone="alerte">En retard de {jours(-dans)}</Pastille>
  if (dans <= alerte) return <Pastille genre="attention" icone="horloge">{dans === 0 ? 'Aujourd’hui' : `Dans ${jours(dans)}`}</Pastille>
  return <Pastille genre="ok" icone="coche">À jour</Pastille>
}
