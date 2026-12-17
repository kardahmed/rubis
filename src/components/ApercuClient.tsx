'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

// Les rubriques de son espace que la vue montre.
const PAGES = ['ads', 'demandes', 'services', 'abonnements', 'devis', 'factures', 'informations']

// Dans la vue client (maquette validée le 17/12/2026) : ses liens restent dans la vue, vers ses rubriques ; le reste ne s'ouvre
// pas, et rien ne s'envoie (sauf la recherche de ses campagnes, qui reste dans la vue). La hauteur de la page part vers la fiche,
// pour que le cadre la montre en entier.
export function ApercuClient({ base }: { base: string }) {
  const router = useRouter()
  useEffect(() => {
    const versVue = (href: string): string => {
      const u = new URL(href, location.origin)
      if (u.origin !== location.origin) return ''
      if (u.pathname === base || u.pathname.startsWith(`${base}/`)) return u.pathname + u.search
      const m = u.pathname.match(/^\/espace(?:\/([a-z-]+))?\/?$/)
      if (!m) return ''
      const page = m[1] ?? 'ads'
      return PAGES.includes(page) ? `${base}/${page}${u.search}` : ''
    }
    const clic = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (!a) return
      e.preventDefault()
      e.stopPropagation()
      const cible = versVue(a.getAttribute('href') ?? '')
      if (cible) router.push(cible, { scroll: false })
    }
    const envoi = (e: SubmitEvent) => {
      const f = e.target instanceof HTMLFormElement ? e.target : null
      const action = f?.getAttribute('action') ?? ''
      if (action === base || action.startsWith(`${base}/`)) return
      e.preventDefault()
      e.stopPropagation()
    }
    // La hauteur : le bas de ce que la page montre. Les pages déjà vues restent dans la page, cachées (le routeur de Next les
    // garde) : elles ne comptent pas.
    const hauteur = () => {
      if (window.parent === window) return
      let bas = 0
      for (const e of document.querySelector('main.panneau')?.children ?? []) {
        const r = e.getBoundingClientRect()
        if (r.height > 0) bas = Math.max(bas, r.bottom)
      }
      const h = bas > 0 ? bas + window.scrollY + 48 : document.documentElement.scrollHeight
      window.parent.postMessage({ rubis: 'hauteur-vue-client', h: Math.ceil(h) }, location.origin)
    }
    let image = 0
    const bientot = () => {
      cancelAnimationFrame(image)
      image = requestAnimationFrame(hauteur)
    }
    document.addEventListener('click', clic, true)
    document.addEventListener('submit', envoi, true)
    const main = document.querySelector('main.panneau')
    const suivi = new ResizeObserver(bientot)
    suivi.observe(document.body)
    if (main) suivi.observe(main)
    // Une autre rubrique, une partie qui arrive ou qui se cache : la page change sans changer de taille.
    const changements = new MutationObserver(bientot)
    if (main) changements.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'hidden', 'class', 'open'] })
    hauteur()
    return () => {
      document.removeEventListener('click', clic, true)
      document.removeEventListener('submit', envoi, true)
      suivi.disconnect()
      changements.disconnect()
      cancelAnimationFrame(image)
    }
  }, [base, router])
  return null
}
