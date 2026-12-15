'use client'

import { useEffect } from 'react'

// Pendant une mise en ligne, la page ouverte peut viser l'ancienne version de Rubis : elle se recharge seule, une fois.
export function RechargerSeul() {
  useEffect(() => {
    try {
      const deja = Number(sessionStorage.getItem('rubis-recharge') ?? 0)
      if (Date.now() - deja > 60_000) {
        sessionStorage.setItem('rubis-recharge', String(Date.now()))
        window.location.reload()
      }
    } catch {
      // Sans stockage, le bouton reste là.
    }
  }, [])
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', textAlign: 'center', padding: 24, fontFamily: 'inherit' }}>
      <div>
        <p style={{ fontWeight: 600, fontSize: 18, margin: 0 }}>Cette page n’a pas pu s’afficher.</p>
        <p style={{ margin: '8px 0 16px', opacity: 0.7 }}>Elle se recharge seule (souvent juste après une mise à jour de Rubis). Si elle reste là, clique ci-dessous.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ padding: '10px 18px', borderRadius: 999, border: 0, background: 'var(--rubis, #e45c5f)', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>
          Recharger la page
        </button>
      </div>
    </div>
  )
}
