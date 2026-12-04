import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TableBudgetsClient } from '@/components/espace'
import { Remarque } from '@/components/plan'
import { Entete, LienBouton } from '@/components/ui'
import { lireMesAds, lireMonEspace, nomBudgetClient } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Devis et bons de commande' }

export default async function DevisEtBonsDeCommande() {
  const [espace, ads] = await Promise.all([lireMonEspace(), lireMesAds()])
  if (!espace) notFound()
  const bc = espace.client.budget_ads === 'bc'
  const cree = bc && espace.client.type !== 'particulier'
  const bons = ads.budgets.filter((b) => b.genre === 'bc')
  return (
    <>
      <Entete
        titre="Devis et bons de commande"
        sous={bc ? `${bons.length} ${bons.length > 1 ? 'bons de commande' : 'bon de commande'}` : 'Vos devis.'}
        actions={
          cree ? (
            <LienBouton href="/espace/bon-de-commande" genre="principal" icone="plus">
              Créer un bon de commande
            </LienBouton>
          ) : undefined
        }
      />
      {bc && (
        <section className="pile">
          <h2>Bons de commande</h2>
          {bons.length === 0 ? (
            <p className="sous">Aucun bon de commande pour l’instant.</p>
          ) : (
            <TableBudgetsClient budgets={bons} />
          )}
          {bons
            .filter((b) => b.etat === 'attente')
            .map((b) => (
              <Remarque key={b.id}>{nomBudgetClient(b)} attend la validation de votre agence. Le budget s’ouvre ensuite.</Remarque>
            ))}
        </section>
      )}
    </>
  )
}
