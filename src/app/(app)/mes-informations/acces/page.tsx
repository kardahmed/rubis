import type { Metadata } from 'next'
import { FormPartenaires } from '@/components/FormPartenaires'
import { Entete } from '@/components/ui'
import { lireProfil } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Partage des accès' }

export default async function PartageDesAcces() {
  const profil = await lireProfil()
  return (
    <>
      <Entete
        retour={{ href: '/mes-informations', label: 'Mes informations' }}
        titre="Partage des accès"
        sous="Ce que chaque client voit dans son espace pour te donner la main sur ses comptes publicitaires."
      />
      <FormPartenaires partenaires={profil.partenaires} />
    </>
  )
}
