'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'

const CLE = 'rubis-fenetre'

// Une fenêtre ouverte en direct (lien collé, page rechargée) : on repasse par la page d'où elle s'ouvre
// (son bouton « Annuler »), puis elle s'y rouvre par-dessus, comme d'habitude.
export function FenetreDirecte() {
  const router = useRouter()
  useEffect(() => {
    const lien = document.querySelector<HTMLAnchorElement>('main.dialogue a[data-retour]') ?? document.querySelector<HTMLAnchorElement>('main.dialogue .actions a[href^="/"]')
    const de = lien?.getAttribute('href')
    const ici = location.pathname + location.search
    if (!de || de.split('?')[0] === location.pathname) return
    try {
      // Jamais deux fois de suite pour la même fenêtre : si elle ne s'ouvre pas par-dessus, elle reste en page.
      const fait = JSON.parse(sessionStorage.getItem(`${CLE}-fait`) ?? '{}') as { ici?: string; le?: number }
      if (fait.ici === ici && Date.now() - (fait.le ?? 0) < 15_000) return
      sessionStorage.setItem(`${CLE}-fait`, JSON.stringify({ ici, le: Date.now() }))
      sessionStorage.setItem(CLE, JSON.stringify({ de: de.split('?')[0], ici, le: Date.now() }))
    } catch {
      return
    }
    router.replace(de)
  }, [router])
  return null
}

// Côté page d'arrivée : la fenêtre mise de côté se rouvre par-dessus.
export function RouvrirFenetre() {
  const router = useRouter()
  const chemin = usePathname()
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(CLE)
      if (!v) return
      const { de, ici, le } = JSON.parse(v) as { de: string; ici: string; le: number }
      if (Date.now() - le > 30_000) return sessionStorage.removeItem(CLE)
      if (chemin !== de) return
      sessionStorage.removeItem(CLE)
      router.push(ici)
    } catch {
      // Rien à rouvrir.
    }
  }, [chemin, router])
  return null
}
