import type { Metadata } from 'next'
import { FormLimites } from '@/components/FormLimites'
import { Entete } from '@/components/ui'
import { lireProfil } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Limites par plateforme' }

export default async function LimitesParPlateforme() {
  const profil = await lireProfil()
  return (
    <>
      <Entete
        retour={{ href: '/mes-informations', label: 'Mes informations' }}
        titre="Limites par plateforme"
        sous="Le nombre d’ad sets par campagne et d’ads par ad set que Rubis accepte dans un plan média."
      />
      <FormLimites limites={profil.limites_ads} />
    </>
  )
}
