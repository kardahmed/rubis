import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Lien expiré' }

export default function InvitationExpiree() {
  return (
    <>
      <div className="acces-titre">
        <h1>Ce lien ne marche plus</h1>
        <p>Il a expiré, ou il a déjà servi. Demandez un nouveau lien à votre agence. Si vous avez déjà choisi votre mot de passe, connectez-vous.</p>
      </div>
      <Link href="/connexion" className="btn principal large haut">
        Aller à la connexion
      </Link>
    </>
  )
}
