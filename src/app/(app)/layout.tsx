import { Suspense, type ReactNode } from 'react'
import { BarreBas } from '@/components/BarreBas'
import { BarreHaut, BarreHautActive, Compte, CompteActif, MenuActif, MenuLiens } from '@/components/Menu'
import { BaseAbsente, Logo } from '@/components/ui'
import { compterAValider, lireProfil } from '@/lib/donnees'
import { basePrete } from '@/lib/supabase/config'

// Nom et logo de « Mes informations », pour le bas du menu.
async function CompteConnecte() {
  const profil = await lireProfil()
  return <CompteActif nom={profil.nom} logo={Boolean(profil.logo)} />
}

// Le menu, avec le nombre d'envois de mes clients qui attendent ma réponse.
async function MenuConnecte() {
  return <MenuActif attente={await compterAValider()} />
}

// Trois niveaux : le menu sur le fond, la barre du haut en verre, puis les cartes blanches de la page.
// Le cadre s'affiche tout de suite ; les données de la page arrivent ensuite.
export default function AppLayout({ children, modale }: { children: ReactNode; modale: ReactNode }) {
  return (
    <div className="fond app">
      <nav className="menu" aria-label="Menu principal">
        <Logo />
        <Suspense fallback={<MenuLiens chemin="" />}>
          {basePrete() ? <MenuConnecte /> : <MenuActif />}
        </Suspense>
        {basePrete() ? (
          <Suspense fallback={<Compte nom="" logo={false} />}>
            <CompteConnecte />
          </Suspense>
        ) : (
          <Compte nom="" logo={false} />
        )}
      </nav>
      <div className="scene-app">
        <Suspense fallback={<BarreHaut />}>
          <BarreHautActive />
        </Suspense>
        <main className="panneau">{basePrete() ? <Suspense fallback={<p className="attente">Chargement…</p>}>{children}</Suspense> : <BaseAbsente />}</main>
      </div>
      <Suspense fallback={null}>
        <BarreBas />
      </Suspense>
      {modale}
    </div>
  )
}
