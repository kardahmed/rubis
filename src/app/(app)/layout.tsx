import { Suspense, type ReactNode } from 'react'
import { BarreBas } from '@/components/BarreBas'
import { RouvrirFenetre } from '@/components/FenetreDirecte'
import { WidgetNigrou } from '@/components/WidgetNigrou'
import { BarreHaut, BarreHautActive, Compte, CompteActif, MenuActif, MenuLiens } from '@/components/Menu'
import { BaseAbsente, Logo } from '@/components/ui'
import { compterDemandesSite } from '@/lib/demandes-site'
import { compterAds, compterAValider, lireProfil } from '@/lib/donnees'
import { lireLlc } from '@/lib/donnees-llc'
import { basePrete } from '@/lib/supabase/config'

// Nom et logo de « Mes informations », pour le bas du menu ; côté LLC, le nom de la LLC.
async function CompteConnecte() {
  const [profil, llc] = await Promise.all([lireProfil(), lireLlc()])
  return <CompteActif nom={profil.nom} logo={Boolean(profil.logo)} nomLlc={llc.nom} />
}

// Le menu, avec le nombre d'envois de mes clients qui attendent ma réponse.
async function MenuConnecte() {
  const [attente, ads, site] = await Promise.all([compterAValider(), compterAds(), compterDemandesSite()])
  return <MenuActif attente={attente} site={site} {...ads} />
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
      <Suspense fallback={null}>
        <RouvrirFenetre />
      </Suspense>
        {basePrete() && (
          <Suspense fallback={null}>
            <WidgetNigrou />
          </Suspense>
        )}
    </div>
  )
}
