import { Suspense, type ReactNode } from 'react'
import { BarreBasEspace, BarreHautEspace, BarreHautEspaceActive, CompteEspace, MenuEspaceActif, MenuEspaceLiens } from '@/components/MenuEspace'
import { BaseAbsente, Logo } from '@/components/ui'
import { lireMonEspace } from '@/lib/espace-client'
import { basePrete } from '@/lib/supabase/config'

// Nom du client connecté et de son agence, pour le bas du menu.
async function CompteConnecte() {
  const espace = await lireMonEspace()
  return <CompteEspace nom={espace?.client.nom ?? ''} agence={espace?.agence?.nom ?? ''} />
}

// Le menu : « Mes demandes » seulement pour une entreprise.
async function MenuConnecte() {
  const espace = await lireMonEspace()
  return <MenuEspaceActif entreprise={espace?.client.type === 'pro'} />
}

// L'espace d'un client : son menu à gauche, son nom en bas, sa page à droite. Même cadre que mon côté, autre contenu.
export default function EspaceLayout({ children, modale }: { children: ReactNode; modale: ReactNode }) {
  return (
    <div className="fond app">
      <nav className="menu" aria-label="Menu principal">
        <Logo href="/espace" />
        <Suspense fallback={<MenuEspaceLiens chemin="" />}>
          {basePrete() ? <MenuConnecte /> : <MenuEspaceActif />}
        </Suspense>
        {basePrete() ? (
          <Suspense fallback={<CompteEspace nom="" agence="" />}>
            <CompteConnecte />
          </Suspense>
        ) : (
          <CompteEspace nom="" agence="" />
        )}
      </nav>
      <div className="scene-app">
        <Suspense fallback={<BarreHautEspace />}>
          <BarreHautEspaceActive />
        </Suspense>
        <main className="panneau">{basePrete() ? <Suspense fallback={<p className="attente">Chargement…</p>}>{children}</Suspense> : <BaseAbsente />}</main>
      </div>
      <Suspense fallback={null}>
        <BarreBasEspace />
      </Suspense>
      {modale}
    </div>
  )
}
