'use client'

import { useEffect } from 'react'

// Les champs de montant s'écrivent « 500 000.00 » quand on les quitte : espaces des milliers, deux chiffres après le point.
export function FormatMontants() {
  useEffect(() => {
    const quitter = (e: FocusEvent) => {
      const champ = e.target
      if (!(champ instanceof HTMLInputElement) || !champ.hasAttribute('data-montant')) return
      const brut = champ.value.replace(/[\s\u00a0\u202f]/g, '').replace(/[^\d.,]/g, '')
      if (!brut) return
      // « 500.000 » (point des milliers) reste 500 000 ; « 19,5 » devient 19.50.
      const n = /^\d+[.,]\d{3}$/.test(brut) ? Number(brut.replace(/[.,]/g, '')) : Number(brut.replace(/,/g, '.').replace(/\.(?=.*\.)/g, ''))
      if (!Number.isFinite(n)) return
      const [entier, centimes] = n.toFixed(2).split('.')
      const ecrit = `${entier.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${centimes}`
      if (ecrit === champ.value) return
      // Passe par le setter natif, pour que les champs pilotés par React voient le changement.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(champ, ecrit)
      champ.dispatchEvent(new Event('input', { bubbles: true }))
    }
    // Les champs de nombres (montants, taux, coûts) refusent les lettres, au clavier comme au collage.
    const estChampNombre = (c: EventTarget | null): c is HTMLInputElement =>
      c instanceof HTMLInputElement && (c.hasAttribute('data-montant') || c.inputMode === 'numeric' || c.inputMode === 'decimal')
    const avant = (e: InputEvent) => {
      // Une lettre tapée ne s'écrit pas. Un texte collé garde ses chiffres : le nettoyage plus bas retire le reste.
      if (estChampNombre(e.target) && e.data && e.data.length === 1 && /[^\d\s.,]/.test(e.data)) e.preventDefault()
    }
    const saisie = (e: Event) => {
      const c = e.target
      if (!estChampNombre(c)) return
      const propre = c.value.replace(/[^\d\s.,\u00a0\u202f]/g, '')
      if (propre !== c.value) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(c, propre)
        c.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }
    document.addEventListener('focusout', quitter)
    document.addEventListener('beforeinput', avant)
    document.addEventListener('input', saisie, true)
    return () => {
      document.removeEventListener('focusout', quitter)
      document.removeEventListener('beforeinput', avant)
      document.removeEventListener('input', saisie, true)
    }
  }, [])
  return null
}
