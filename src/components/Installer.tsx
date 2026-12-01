'use client'

import Image from 'next/image'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Icone, classeBouton } from './ui'

type Invite = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

const CLE = 'rubis-installer-plus-tard'
const rien = () => () => {}

// Téléphone, pas encore installé, pas mis de côté : on propose l'installation.
function aProposer() {
  try {
    const installe = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    return !installe && localStorage.getItem(CLE) !== '1' && window.matchMedia('(max-width: 760px)').matches
  } catch {
    return false
  }
}
const surIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

// « Installer Rubis sur ce téléphone » : l'icône sur l'écran d'accueil, ouverture en plein écran.
// Android propose l'installation ; sur iPhone, on indique le chemin dans Safari.
export function Installer() {
  const proposer = useSyncExternalStore(rien, aProposer, () => false)
  const iphone = useSyncExternalStore(rien, surIphone, () => false)
  const [invite, setInvite] = useState<Invite | null>(null)
  const [ferme, setFerme] = useState(false)

  useEffect(() => {
    const surInvite = (e: Event) => {
      e.preventDefault()
      setInvite(e as Invite)
    }
    window.addEventListener('beforeinstallprompt', surInvite)
    return () => window.removeEventListener('beforeinstallprompt', surInvite)
  }, [])

  if (!proposer || ferme || (!invite && !iphone)) return null
  const plusTard = () => {
    try {
      localStorage.setItem(CLE, '1')
    } catch {}
    setFerme(true)
  }

  return (
    <div className="installer" role="region" aria-label="Installer Rubis">
      <div className="ligne" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
        <Image src="/logo-rubis.png" alt="" width={44} height={44} style={{ flex: 'none' }} />
        <div className="deux-lignes">
          <span className="fort">Installer Rubis sur ce téléphone</span>
          <span className="petit">
            {iphone && !invite
              ? 'Dans Safari, touche Partager, puis « Sur l’écran d’accueil ».'
              : 'Une icône sur l’écran d’accueil, en plein écran, sans barre du navigateur.'}
          </span>
        </div>
      </div>
      <div className="ligne">
        {invite && (
          <button
            type="button"
            className={classeBouton('principal')}
            onClick={async () => {
              await invite.prompt()
              await invite.userChoice
              setFerme(true)
            }}
          >
            <Icone nom="telecharger" />
            Installer
          </button>
        )}
        <button type="button" className={classeBouton('nu')} onClick={plusTard}>
          Plus tard
        </button>
      </div>
    </div>
  )
}
