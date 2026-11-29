import { Suspense, type ReactNode } from 'react'
import { MenuActif, MenuLiens } from '@/components/Menu'
import { BaseAbsente, Logo } from '@/components/ui'
import { basePrete } from '@/lib/supabase/config'

// Le menu repose sur le fond clair, le contenu est sur le grand panneau vitré.
// Le cadre s'affiche tout de suite ; les données de la page arrivent ensuite.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fond app">
      <nav className="menu" aria-label="Menu principal">
        <Logo />
        <Suspense fallback={<MenuLiens chemin="" />}>
          <MenuActif />
        </Suspense>
      </nav>
      <main className="verre panneau">
        {basePrete() ? <Suspense fallback={<p className="attente">Chargement…</p>}>{children}</Suspense> : <BaseAbsente />}
      </main>
    </div>
  )
}
