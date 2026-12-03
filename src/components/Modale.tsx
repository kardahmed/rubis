'use client'

import { useRouter } from 'next/navigation'
import { Suspense, useEffect, type ReactNode } from 'react'

// Fenêtre ouverte par-dessus la page en cours : la page reste derrière, floutée.
// Échap ou un clic sur le fond la ferment (retour à la page d'avant).
export function Modale({ children }: { children: ReactNode }) {
  const router = useRouter()
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && router.back()
    document.addEventListener('keydown', touche)
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', touche)
      document.body.style.overflow = avant
    }
  }, [router])
  return (
    <div className="modale-fond" onMouseDown={(e) => e.target === e.currentTarget && router.back()}>
      <main className="verre dialogue" role="dialog" aria-modal="true">
        <Suspense fallback={<p className="attente">Chargement…</p>}>{children}</Suspense>
      </main>
    </div>
  )
}
