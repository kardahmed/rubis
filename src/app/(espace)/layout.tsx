import { Suspense, type ReactNode } from 'react'
import { RouvrirFenetre } from '@/components/FenetreDirecte'
import { BarreBasEspace, BarreHautEspace, BarreHautEspaceActive, CompteEspace, MenuEspaceActif, MenuEspaceLiens } from '@/components/MenuEspace'
import { BaseAbsente, Logo } from '@/components/ui'
import { lienWhatsApp } from '@/lib/espace'
import { identiteEspace, lireMonEspace, nonLuesDe } from '@/lib/espace-client'
import { basePrete } from '@/lib/supabase/config'

// Bas du menu : le client connecté et son agence ; un espace de groupe, le groupe et ses sociétés (maquette du 21/12/2026).
async function CompteConnecte() {
  const espace = await lireMonEspace()
  const { nom, role } = identiteEspace(espace)
  return <CompteEspace nom={nom} agence={espace?.agence?.nom ?? ''} role={role} />
}

// Le menu, la barre du haut et la barre du bas suivent le type de client : une agence a « Mes clients ».
// Dans une agence, ils suivent aussi qui est connecté : son propriétaire ou un de ses project managers (27/12/2026).
async function MenuConnecte() {
  const espace = await lireMonEspace()
  return <MenuEspaceActif type={espace?.client.type} membre={Boolean(espace?.membre)} />
}
async function BarreHautConnectee() {
  const espace = await lireMonEspace()
  return <BarreHautEspaceActive type={espace?.client.type} membre={Boolean(espace?.membre)} nonLues={await nonLuesDe(espace)} whatsapp={lienWhatsApp(espace?.agence?.telephone)} />
}
async function BarreBasConnectee() {
  const espace = await lireMonEspace()
  return <BarreBasEspace type={espace?.client.type} membre={Boolean(espace?.membre)} nonLues={await nonLuesDe(espace)} whatsapp={lienWhatsApp(espace?.agence?.telephone)} />
}

// L'espace d'un client : son menu à gauche, son nom en bas, sa page à droite. Même cadre que mon côté, autre contenu.
export default function EspaceLayout({ children, modale }: { children: ReactNode; modale: ReactNode }) {
  return (
    <div className="fond app">
      <nav className="menu" aria-label="Menu principal">
        <Logo href="/espace" />
        <Suspense fallback={<MenuEspaceLiens chemin="" />}>{basePrete() ? <MenuConnecte /> : <MenuEspaceActif />}</Suspense>
        {basePrete() ? (
          <Suspense fallback={<CompteEspace nom="" agence="" />}>
            <CompteConnecte />
          </Suspense>
        ) : (
          <CompteEspace nom="" agence="" />
        )}
      </nav>
      <div className="scene-app">
        <Suspense fallback={<BarreHautEspace />}>{basePrete() ? <BarreHautConnectee /> : <BarreHautEspaceActive />}</Suspense>
        <main className="panneau">{basePrete() ? <Suspense fallback={<p className="attente">Chargement…</p>}>{children}</Suspense> : <BaseAbsente />}</main>
      </div>
      <Suspense fallback={null}>{basePrete() ? <BarreBasConnectee /> : <BarreBasEspace />}</Suspense>
      {modale}
      <Suspense fallback={null}>
        <RouvrirFenetre />
      </Suspense>
    </div>
  )
}
