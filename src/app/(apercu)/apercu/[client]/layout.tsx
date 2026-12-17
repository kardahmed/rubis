import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'
import { ApercuClient } from '@/components/ApercuClient'
import { BarreHautEspaceActive, CompteEspace, MenuEspaceActif } from '@/components/MenuEspace'
import { Logo } from '@/components/ui'
import { estIdentifiant } from '@/lib/donnees'
import { lireMonEspace } from '@/lib/espace-client'
import { definirVue } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Vue client' }

// La vue client (onglet « Vue client » de sa fiche, maquette validée le 17/12/2026) : son espace tel qu'il le voit, avec son
// menu et ses rubriques, dans un cadre de sa fiche. C'est une vue : rien ne s'y envoie.
async function Coque({ params, children }: { params: Promise<{ client: string }>; children: ReactNode }) {
  const { client } = await params
  if (!estIdentifiant(client)) notFound()
  definirVue(client)
  // Rien pour un client qui n'est pas à moi : la base ne le rend pas.
  const espace = await lireMonEspace()
  if (!espace) notFound()
  const base = `/apercu/${client}`
  return (
    <div className="fond app">
      <nav className="menu" aria-label="Menu de son espace">
        <Logo href={base} />
        <MenuEspaceActif type={espace.client.type} base={base} />
        <CompteEspace nom={espace.client.nom} agence={espace.agence?.nom ?? ''} base={base} />
      </nav>
      <div className="scene-app">
        <BarreHautEspaceActive type={espace.client.type} base={base} />
        <main className="panneau">{children}</main>
      </div>
      <ApercuClient base={base} />
    </div>
  )
}

export default function LayoutVueClient({ children, params }: { children: ReactNode; params: Promise<{ client: string }> }) {
  return (
    <Suspense fallback={<p className="attente">Chargement…</p>}>
      <Coque params={params}>{children}</Coque>
    </Suspense>
  )
}
