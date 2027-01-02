import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Confidentialité' }

// Règles de confidentialité, publiques : Google les demande pour Google Drive, Meta pour la validation de l'application
// (textes validés le 01/01/2027).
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
          <b>Meta.</b> Rubis est l’outil de Sensium X L.L.C. Il lit les campagnes et les résultats des comptes publicitaires que les clients confient à l’agence, et crée leurs publicités. Il lit aussi le nom des pages et des comptes
          Instagram confiés, et y publie les contenus prévus. Ces données servent seulement à gérer les campagnes et à montrer ses résultats à chaque client. Elles ne sont pas vendues.
        </p>
        <p>
          <b>Prestataires.</b> Supabase (base de données), Hostinger (hébergement) et Anthropic (analyse des résultats par IA).
        </p>
        <p>
          <b>Données.</b> Les données sont hébergées chez Supabase et Hostinger. Les accès (Google, Meta) sont enregistrés chiffrés. L’agence peut déconnecter Google Drive à tout moment depuis Rubis, et retirer l’accès depuis son compte
          Google.
        </p>
        <p>
          <b>Contact.</b> Pour toute question : <a href="mailto:contact@ahmatkard.com">contact@ahmatkard.com</a>. Pour faire supprimer vos données :{' '}
          <Link href="/suppression-des-donnees" className="lien-rouge" style={{ fontSize: 'inherit' }}>
            Suppression des données
          </Link>
          .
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
