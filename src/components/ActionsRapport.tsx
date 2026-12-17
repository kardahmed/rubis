'use client'

import { useState } from 'react'
import { envoyerRapport, lienRapport } from '@/app/(app)/clients/rapport-actions'
import { Icone, classeBouton } from '@/components/ui'

// Les actions du rapport (maquette validée le 17/12/2026) : le PDF ; l'e-mail à son adresse ; copier son lien, à coller sur
// WhatsApp ; l'envoyer sur WhatsApp, la discussion ouverte sur son numéro avec le message et le lien déjà écrits (proposition
// acceptée le 17/12/2026).
export function ActionsRapport({
  client,
  cle,
  du,
  au,
  pdf,
  email,
  whatsapp,
  periode,
}: {
  client: string
  cle: string
  du: string
  au: string
  pdf: string
  email: string
  whatsapp: string
  periode: string
}) {
  const [etat, setEtat] = useState<'' | 'copie' | 'cours'>('')
  const [envoi, setEnvoi] = useState<'' | 'cours' | 'fait'>('')
  const [probleme, setProbleme] = useState('')
  const lien = async () => {
    setProbleme('')
    const r = await lienRapport(client, cle, du, au)
    if ('probleme' in r) {
      setProbleme(r.probleme)
      return ''
    }
    return `${window.location.origin}/r/${r.jeton}`
  }
  const copier = async () => {
    setEtat('cours')
    const url = await lien()
    if (url) {
      try {
        await navigator.clipboard.writeText(url)
        setEtat('copie')
        setTimeout(() => setEtat(''), 2500)
        return
      } catch {
        setProbleme(`Copie impossible ici : ${url}`)
      }
    }
    setEtat('')
  }
  const parEmail = async () => {
    setProbleme('')
    setEnvoi('cours')
    const r = await envoyerRapport(client, cle, du, au)
    if ('probleme' in r) {
      setProbleme(r.probleme)
      setEnvoi('')
      return
    }
    setEnvoi('fait')
    setTimeout(() => setEnvoi(''), 4000)
  }
  // La fenêtre s'ouvre tout de suite, au clic, pour ne pas être bloquée ; WhatsApp s'y charge quand le lien est prêt.
  const envoyer = async () => {
    const fenetre = window.open('about:blank', '_blank')
    const url = await lien()
    if (!url) {
      fenetre?.close()
      return
    }
    const texte = `Bonjour, voici le rapport de vos campagnes, ${periode} : ${url}`
    const cible = `https://wa.me/${whatsapp}?text=${encodeURIComponent(texte)}`
    if (fenetre) fenetre.location.href = cible
    else window.location.href = cible
  }
  return (
    <div className="ligne" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      {probleme && <span className="petit" style={{ color: 'var(--sombre)', overflowWrap: 'anywhere' }}>{probleme}</span>}
      <a href={pdf} target="_blank" rel="noopener" className={classeBouton()}>
        <Icone nom="telecharger" />
        Télécharger le PDF
      </a>
      {email && (
        <button type="button" className={classeBouton()} onClick={parEmail} disabled={envoi !== ''} title={`À ${email}`}>
          <Icone nom={envoi === 'fait' ? 'coche' : 'envoi'} />
          {envoi === 'fait' ? `Envoyé à ${email}` : envoi === 'cours' ? 'Envoi…' : 'Envoyer par e-mail'}
        </button>
      )}
      <button type="button" className={classeBouton()} onClick={copier} disabled={etat === 'cours'}>
        <Icone nom={etat === 'copie' ? 'coche' : 'copier'} />
        {etat === 'copie' ? 'Lien copié' : 'Copier le lien'}
      </button>
      {whatsapp && (
        <button type="button" className={classeBouton()} onClick={envoyer}>
          <Icone nom="bulle" />
          Envoyer sur WhatsApp
        </button>
      )}
    </div>
  )
}
