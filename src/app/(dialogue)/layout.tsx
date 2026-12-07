import { Suspense, type ReactNode } from 'react'
import { FenetreDirecte } from '@/components/FenetreDirecte'
import { BaseAbsente } from '@/components/ui'
import { basePrete } from '@/lib/supabase/config'

// Boîte de dialogue : panneau vitré arrondi au centre du fond, champs opaques, actions en bas.
export default function DialogueLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fond scene">
      <main className="verre dialogue">
        {basePrete() ? <Suspense fallback={<p className="attente">Chargement…</p>}>{children}</Suspense> : <BaseAbsente />}
      </main>
      <FenetreDirecte />
    </div>
  )
}
