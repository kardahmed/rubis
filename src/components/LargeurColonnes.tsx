'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { reglerLargeur } from '@/app/(app)/media-buying/actions'
import { LARGEUR_MAX, LARGEUR_MIN } from '@/lib/largeurs'

// Media buying : la poignée au bord droit du titre d'une colonne (maquette validée par Ahmad le 26/12/2026). On la glisse pour
// élargir ou rétrécir la colonne, comme dans Meta ; au clavier, les flèches gauche et droite (avec Maj : plus vite).
// La largeur change tout de suite à l'écran, puis s'enregistre quand on lâche.

type Prise = { x: number; largeur: number; table: number; col: HTMLTableColElement; tableau: HTMLTableElement; derniere: number }
const borner = (n: number) => Math.round(Math.min(LARGEUR_MAX, Math.max(LARGEUR_MIN, n)))

export function PoigneeColonne({ cle, nom, plateforme }: { cle: string; nom: string; plateforme: 'meta' | 'tiktok' }) {
  const prise = useRef<Prise | null>(null)
  const attente = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [glisse, setGlisse] = useState(false)
  useEffect(() => () => {
    if (attente.current) clearTimeout(attente.current)
  }, [])

  // La colonne (son <col>) et le tableau de cette poignée, avec leur largeur à l'écran.
  const saisir = (el: HTMLElement, x: number): Prise | null => {
    const th = el.closest('th')
    const tableau = el.closest('table')
    const col = tableau?.querySelector<HTMLTableColElement>(`col[data-cle="${CSS.escape(cle)}"]`)
    if (!th || !tableau || !col) return null
    const largeur = th.getBoundingClientRect().width
    return { x, largeur, table: tableau.getBoundingClientRect().width, col, tableau, derniere: largeur }
  }
  const montrer = (p: Prise, largeur: number) => {
    p.col.style.width = `${largeur}px`
    p.tableau.style.width = `${Math.round(p.table + largeur - p.largeur)}px`
  }
  const enregistrer = (largeur: number) => {
    void reglerLargeur(cle, largeur, plateforme).catch(() => undefined)
  }

  const appuyer = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return
    const p = saisir(e.currentTarget, e.clientX)
    if (!p) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    prise.current = p
    setGlisse(true)
    document.body.classList.add('col-glisse')
  }
  const bouger = (e: PointerEvent<HTMLSpanElement>) => {
    const p = prise.current
    if (!p) return
    p.derniere = borner(p.largeur + e.clientX - p.x)
    montrer(p, p.derniere)
  }
  const lacher = (e: PointerEvent<HTMLSpanElement>) => {
    const p = prise.current
    if (!p) return
    prise.current = null
    setGlisse(false)
    document.body.classList.remove('col-glisse')
    // Un geste annulé (le navigateur reprend la main) garde la dernière largeur montrée.
    const largeur = e.type === 'pointercancel' ? p.derniere : borner(p.largeur + e.clientX - p.x)
    montrer(p, largeur)
    if (Math.abs(largeur - p.largeur) >= 1) enregistrer(largeur)
  }
  const clavier = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const p = saisir(e.currentTarget, 0)
    if (!p) return
    const pas = (e.shiftKey ? 50 : 10) * (e.key === 'ArrowLeft' ? -1 : 1)
    const largeur = borner(p.largeur + pas)
    montrer(p, largeur)
    if (attente.current) clearTimeout(attente.current)
    attente.current = setTimeout(() => enregistrer(largeur), 500)
  }

  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={`Largeur de « ${nom} »`}
      tabIndex={0}
      title="Glisse pour régler la largeur"
      className={`col-poignee${glisse ? ' vue' : ''}`}
      onPointerDown={appuyer}
      onPointerMove={bouger}
      onPointerUp={lacher}
      onPointerCancel={lacher}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={clavier}
    />
  )
}
