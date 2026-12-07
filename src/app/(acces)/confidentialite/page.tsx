import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Confidentialité' }

// Règles de confidentialité, publiques : Google les demande pour la connexion de Rubis à Google Drive.
export default function Confidentialite() {
  return (
    <>
      <div className="acces-titre">
        <h1>Confidentialité</h1>
        <p>Rubis est l’outil privé de gestion d’une agence : devis, factures, campagnes publicitaires et espaces clients.</p>
      </div>
      <div className="pile" style={{ gap: 12 }}>
        <p>
          <b>Google Drive.</b> Rubis se connecte au Drive de l’agence pour créer un dossier par client, y déposer les visuels publicitaires que le client téléverse, et les relire pour créer ses publicités. Rubis ne lit rien d’autre, ne
          vend aucune donnée et ne la partage avec personne, sauf avec Meta pour les publicités que l’agence crée.
        </p>
        <p>
          <b>Données.</b> Les données sont hébergées chez Supabase et Hostinger. Les accès (Google, Meta) sont enregistrés chiffrés. L’agence peut déconnecter Google Drive à tout moment depuis Rubis, et retirer l’accès depuis son compte
          Google.
        </p>
        <p>
          <b>Contact.</b> Pour toute question : <a href="mailto:rubis@ahmatkard.com">rubis@ahmatkard.com</a>.
        </p>
        <p>
          <Link href="/connexion" className="lien">
            Retour à la connexion
          </Link>
        </p>
      </div>
    </>
  )
}
