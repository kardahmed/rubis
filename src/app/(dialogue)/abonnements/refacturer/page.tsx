import type { Metadata } from 'next'
import Link from 'next/link'
import { FormRefacturer } from '@/components/FormRefacturer'
import { Message, classeBouton } from '@/components/ui'
import { aujourdhui, joursEntre } from '@/lib/calculs'
import { estIdentifiant, lireClient, lireProfil, listerAbonnements } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'

export const metadata: Metadata = { title: 'Refacturer' }

type Recherche = { ids?: string | string[]; client?: string | string[] }

// Ce qu'on refacture : les abonnements cochés (ids), ou ce qui arrive à échéance chez un client (client).
export default async function Refacturer({ searchParams }: { searchParams: Promise<Recherche> }) {
  const { ids, client } = await searchParams
  const [abonnements, profil] = await Promise.all([listerAbonnements(), lireProfil()])
  const jour = aujourdhui()
  const voulus = (Array.isArray(ids) ? ids : ids ? ids.split(',') : []).filter(estIdentifiant)
  const choisis =
    typeof client === 'string' && estIdentifiant(client)
      ? abonnements.filter((a) => a.client_id === client && joursEntre(jour, a.echeance) <= profil.alerte_jours)
      : abonnements.filter((a) => voulus.includes(a.id))

  const probleme = !choisis.length
    ? 'Coche au moins un abonnement à refacturer.'
    : new Set(choisis.map((a) => a.client_id)).size > 1
      ? 'Une facture ne porte qu’un seul client : coche les abonnements d’un même client.'
      : null
  if (probleme)
    return (
      <>
        <h1 id="titre">Refacturer</h1>
        <Message genre="erreur">{probleme}</Message>
        <div className="actions">
          <Link href="/abonnements" className={classeBouton()}>
            Retour aux abonnements
          </Link>
        </div>
      </>
    )

  // Chaque élément garde son abonnement et sa place (à partir de 1) : sa remise s'y rattache.
  const lignes = choisis.flatMap((a) =>
    a.elements.map((e, i) => ({ id: a.id, n: i + 1, nom: e.nom, devise: e.devise, prix: e.prix, achat: e.achat, transaction: e.transaction, fixe: e.prix_an !== null, echeance: a.echeance })),
  )
  const [fiche, projets] = await Promise.all([lireClient(choisis[0].client_id), listerProjets()])
  return <FormRefacturer ids={choisis.map((a) => a.id)} client={choisis[0].client_nom} lignes={lignes} tauxDefaut={profil.taux_dollar} margeDefaut={profil.marge_refacturation} modeDefaut={fiche?.mode_paiement ?? 'virement'} projets={projets} />
}
