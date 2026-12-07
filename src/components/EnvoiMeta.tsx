'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

// Le bouton d'envoi : pendant que Meta crée, il le dit et ne se clique pas deux fois.
export function BoutonEnvoiMeta({ children, attente }: { children: ReactNode; attente: string }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" className="btn principal" disabled={pending} aria-busy={pending}>
      {pending ? attente : children}
    </button>
  )
}

// La réponse de Meta montrée là où l'on vient de cliquer : la page y revient toute seule, sans chercher en haut.
export function ReponseIci({ children }: { children: ReactNode }) {
  const ici = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ici.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])
  return (
    <div ref={ici} role="alert">
      {children}
    </div>
  )
}
