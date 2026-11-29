import type { Metadata } from 'next'
import { FormNouveauMotDePasse } from '@/components/FormsAcces'

export const metadata: Metadata = { title: 'Nouveau mot de passe' }

export default function NouveauMotDePasse() {
  return (
    <>
      <div className="acces-titre">
        <h1>Nouveau mot de passe</h1>
        <p>Choisis le mot de passe que tu utiliseras pour te connecter.</p>
      </div>
      <FormNouveauMotDePasse />
    </>
  )
}
