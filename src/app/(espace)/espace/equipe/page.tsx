import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TableEquipe } from '@/components/Equipe'
import { Entete, LienBouton } from '@/components/ui'
import { lireEquipe, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Équipe' }

// L'équipe d'une agence (maquette validée le 27/12/2026), pour son propriétaire : lui, puis ses project managers, chacun avec
// ses clients confiés. Il invite un project manager, lui renvoie son lien ou le retire. Un project manager ne voit pas cette page.
export default async function EquipeAgence() {
  const [espace, equipe] = await Promise.all([lireMonEspace(), lireEquipe()])
  if (!espace || espace.client.type !== 'agence' || espace.membre || !equipe) notFound()
  const n = equipe.membres.length + 1
  return (
    <>
      <Entete
        titre="Équipe"
        sous={`${n} membre${n > 1 ? 's' : ''}`}
        actions={
          <LienBouton href="/espace/equipe/inviter" genre="principal" icone="plus">
            Inviter un project manager
          </LienBouton>
        }
      />
      <TableEquipe proprietaire={equipe.proprietaire} membres={equipe.membres} base="/espace/equipe" />
    </>
  )
}
