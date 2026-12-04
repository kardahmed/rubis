import type { Metadata } from 'next'
import { FormBienvenue } from '@/components/FormsAcces'

export const metadata: Metadata = { title: 'Bienvenue' }

// Première arrivée d'un client par son lien d'invitation : il choisit son mot de passe.
export default function Bienvenue() {
  return (
    <>
      <div className="acces-titre">
        <h1>Bienvenue</h1>
        <p>Choisissez le mot de passe de votre espace client. Vous l’utiliserez avec votre adresse e-mail pour vous connecter.</p>
      </div>
      <FormBienvenue />
    </>
  )
}
