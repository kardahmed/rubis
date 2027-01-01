import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Suppression des données' }

// Page publique : Meta demande son adresse dans la fiche de l'application (texte validé le 01/01/2027).
export default function SuppressionDesDonnees() {
  return (
    <>
      <div className="acces-titre">
        <h1>Suppression des données</h1>
      </div>
      <div className="pile" style={{ gap: 12 }}>
        <p>
          Pour faire supprimer vos données, écrivez à <a href="mailto:contact@ahmatkard.com">contact@ahmatkard.com</a> avec le nom de votre entreprise. Nous supprimons les données reçues de Meta sous 30 jours et nous vous le confirmons.
          Les factures sont gardées pour la durée prévue par la loi.
        </p>
        <p>Vous pouvez aussi retirer l’accès de l’agence à tout moment dans les paramètres de votre Business Manager, à la page « Partenaires ».</p>
        <p>
          <Link href="/confidentialite" className="lien">
            Confidentialité
          </Link>
        </p>
      </div>
    </>
  )
}
