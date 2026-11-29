'use client'

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

// Les pages visitées restent en mémoire quand on navigue ailleurs.
// Pour un formulaire de création, on repart d'un formulaire vide après un envoi :
// dès que la page est cachée, son contenu est recréé.
export function ANeuf({ children }: { children: ReactNode }) {
  const [cle, setCle] = useState(0)
  const relancer = useCallback(() => setCle((c) => c + 1), [])
  return (
    <Garde key={cle} relancer={relancer}>
      {children}
    </Garde>
  )
}

function Garde({ relancer, children }: { relancer: () => void; children: ReactNode }) {
  const envoye = useRef(false)
  useLayoutEffect(
    () => () => {
      if (envoye.current) {
        envoye.current = false
        relancer()
      }
    },
    [relancer],
  )
  // L'envoi du formulaire remonte jusqu'ici : on note qu'il a eu lieu.
  return (
    <div style={{ display: 'contents' }} onSubmit={() => (envoye.current = true)}>
      {children}
    </div>
  )
}
