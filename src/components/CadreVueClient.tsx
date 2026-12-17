'use client'

import { useEffect, useRef, useState } from 'react'

// L'onglet « Vue client » de la fiche (maquette validée le 17/12/2026) : son espace dans un cadre, à la hauteur de sa page.
export function CadreVueClient({ src, titre }: { src: string; titre: string }) {
  const cadre = useRef<HTMLIFrameElement>(null)
  const [hauteur, setHauteur] = useState(900)
  useEffect(() => {
    const recevoir = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== cadre.current?.contentWindow) return
      const d = e.data as { rubis?: string; h?: unknown }
      if (d?.rubis === 'hauteur-vue-client' && typeof d.h === 'number' && Number.isFinite(d.h)) setHauteur(Math.min(Math.max(Math.round(d.h), 640), 20000))
    }
    window.addEventListener('message', recevoir)
    return () => window.removeEventListener('message', recevoir)
  }, [])
  return <iframe ref={cadre} src={src} title={titre} className="cadre-vue-client" style={{ height: hauteur }} />
}
