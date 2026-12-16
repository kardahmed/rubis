'use client'

import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Icone, classeBouton } from './ui'

// Le bouton qui lance une analyse : pendant que Rubis prépare le dossier, il le dit et ne se clique pas deux fois.
export function BoutonAnalyse({ children, attente, principal }: { children: ReactNode; attente: string; principal?: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" className={classeBouton(principal ? 'principal' : 'secondaire')} disabled={pending} aria-busy={pending}>
      <Icone nom="cycle" />
      {pending ? attente : children}
    </button>
  )
}

// Tant qu'une analyse tourne, la page se relit toute seule : rien à recharger à la main.
export function RelireBientot({ secondes = 6 }: { secondes?: number }) {
  const router = useRouter()
  useEffect(() => {
    const minuteur = setInterval(() => router.refresh(), secondes * 1000)
    return () => clearInterval(minuteur)
  }, [router, secondes])
  return null
}
