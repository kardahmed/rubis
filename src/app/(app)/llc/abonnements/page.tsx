import type { Metadata } from 'next'
import { AbonnementsLlc } from '@/components/AbonnementsLlc'
import { Entete, LienBouton } from '@/components/ui'

export const metadata: Metadata = { title: 'Abonnements de la LLC' }

// Les abonnements des clients de la LLC (31/12/2026), comme ceux de l'auto-entreprise, dans la devise de chacun.
export default async function AbonnementsDeLaLlc({ searchParams }: { searchParams: Promise<{ erreur?: string | string[] }> }) {
  const { erreur } = await searchParams
  return (
    <>
      <Entete
        titre="Abonnements de la LLC"
        actions={
          <LienBouton href="/llc/abonnements/nouveau" genre="principal" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        }
      />
      <AbonnementsLlc erreur={typeof erreur === 'string' ? erreur : ''} />
    </>
  )
}
