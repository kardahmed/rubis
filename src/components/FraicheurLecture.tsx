'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { actualiser, etatLecture } from '@/app/(app)/media-buying/actualiser-actions'
import type { Plateforme } from '@/lib/fraicheur'
import { Icone, classeBouton } from './ui'

// Le haut de Media buying, à droite (maquette validée par Ahmad le 27/12/2026) : l'heure des chiffres affichés et depuis
// combien de temps, le bouton « Actualiser » qui relit tout de suite chez la plateforme, et la page qui se met à jour toute
// seule quand une nouvelle lecture arrive. La page le recrée à chaque nouvelle heure (« key ») : il repart de ce qu'elle dit.

const NB = '\u00a0'
const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' })
const heure = (iso: string) => HEURE.format(new Date(iso)).replace(':', `${NB}h${NB}`)
const NOMS: Record<Plateforme, string> = { meta: 'Meta', tiktok: 'TikTok' }
const deux = (n: number) => String(n).padStart(2, '0')

function depuis(iso: string, maintenant: number) {
  const minutes = Math.floor((maintenant - Date.parse(iso)) / 60_000)
  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes}${NB}min`
  if (minutes < 24 * 60) return `il y a ${Math.floor(minutes / 60)}${NB}h${minutes % 60 ? `${NB}${deux(minutes % 60)}` : ''}`
  return 'il y a plus d’un jour'
}

const PAUSE = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function FraicheurLecture({ plateforme, comptes, maximum, lu, reprise: repriseServeur }: { plateforme: Plateforme; comptes: string[]; maximum: boolean; lu: string | null; reprise: string | null }) {
  const router = useRouter()
  const nom = NOMS[plateforme]
  // L'heure n'est calculée qu'une fois la page affichée : le serveur et le navigateur montrent d'abord la même chose.
  const [maintenant, setMaintenant] = useState<number | null>(null)
  const [lecture, setLecture] = useState(false)
  const [reprise, setReprise] = useState(repriseServeur)
  const [probleme, setProbleme] = useState('')
  const vivant = useRef(true)
  const cle = comptes.join(',')

  useEffect(() => {
    vivant.current = true
    const premier = setTimeout(() => setMaintenant(Date.now()), 0)
    const tic = setInterval(() => setMaintenant(Date.now()), 30_000)
    // Chaque minute, si la page est à l'écran : une nouvelle lecture est arrivée ? la page se met à jour.
    const sonde = setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      const f = await etatLecture(plateforme, cle ? cle.split(',') : [], maximum).catch(() => null)
      if (!vivant.current || !f) return
      setReprise(f.reprise)
      if (f.lu && f.lu !== lu && (!lu || Date.parse(f.lu) > Date.parse(lu))) router.refresh()
    }, 60_000)
    return () => {
      vivant.current = false
      clearTimeout(premier)
      clearInterval(tic)
      clearInterval(sonde)
    }
  }, [plateforme, cle, maximum, lu, router])

  const attendre = reprise && (maintenant ?? 0) < Date.parse(reprise) ? reprise : null

  const lancer = async () => {
    setLecture(true)
    setProbleme('')
    const liste = cle ? cle.split(',') : []
    const d = await actualiser(plateforme, liste, maximum).catch(() => ({ etat: 'indisponible' as const, reprise: null }))
    if (d.etat === 'limite') {
      setReprise(d.reprise ?? null)
      setLecture(false)
      return
    }
    if (d.etat === 'reconnecter' || d.etat === 'indisponible') {
      setProbleme(d.etat === 'reconnecter' ? `${nom} a fermé la connexion : reconnecte-le dans Mes informations.` : `${nom} n’est pas relié à Rubis.`)
      setLecture(false)
      return
    }
    if (d.etat === 'frais') {
      router.refresh()
      setLecture(false)
      return
    }
    // La lecture tourne : on guette la nouvelle heure des chiffres, au plus une minute et demie.
    const fin = Date.now() + 90_000
    while (Date.now() < fin) {
      await PAUSE(3000)
      const f = await etatLecture(plateforme, liste, maximum).catch(() => null)
      if (!f) continue
      if (f.reprise) {
        setReprise(f.reprise)
        break
      }
      if (f.lu && f.lu !== lu) {
        router.refresh()
        setLecture(false)
        return
      }
    }
    if (vivant.current) {
      setLecture(false)
      setProbleme(`${nom} n’a pas répondu à temps. Réessaie dans un instant.`)
    }
  }

  return (
    <span className="buying-frais">
      {lecture ? (
        <span className="petit">Rubis lit les chiffres chez {nom}…</span>
      ) : attendre ? (
        <span className="pastille attention">
          <Icone nom="horloge" taille={14} />
          {nom} demande d’attendre{NB}: nouvel essai à {heure(attendre)}
        </span>
      ) : probleme ? (
        <span className="petit buying-frais-probleme">{probleme}</span>
      ) : (
        <span className="petit">{lu ? `Chiffres de ${nom} lus à ${heure(lu)}${maintenant ? `, ${depuis(lu, maintenant)}` : ''}` : `Chiffres de ${nom} pas encore lus`}</span>
      )}
      <button type="button" className={classeBouton()} onClick={lancer} disabled={lecture || Boolean(attendre)} aria-busy={lecture || undefined}>
        <span className={lecture ? 'buying-frais-tourne' : undefined} style={{ display: 'inline-flex' }}>
          <Icone nom="cycle" />
        </span>
        {lecture ? 'Actualisation…' : 'Actualiser'}
      </button>
    </span>
  )
}
