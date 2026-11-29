'use client'

import { useRef, useState } from 'react'
import { enregistrerLogo, retirerLogo } from '@/app/(app)/mes-informations/actions'
import { reduire } from '@/lib/image'
import { Icone, Message, classeBouton } from './ui'

// Logo de l'activité : ajouté, remplacé ou retiré tout de suite, sans attendre « Enregistrer ».
export function ChoixLogo({ logo }: { logo: string }) {
  const champ = useRef<HTMLInputElement>(null)
  const [chemin, setChemin] = useState(logo)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  async function envoyer(fichier: File | undefined) {
    if (!fichier) return
    setEnCours(true)
    setErreur('')
    try {
      if (fichier.type === 'application/pdf') throw new Error('PDF')
      const donnees = new FormData()
      donnees.set('fichier', await reduire(fichier, 600, 'image/png'))
      const resultat = await enregistrerLogo(donnees)
      if (resultat.erreur) setErreur(resultat.erreur)
      else setChemin(resultat.chemin ?? '')
    } catch {
      setErreur('Cette image ne peut pas être lue. Essaie avec un fichier JPEG ou PNG.')
    } finally {
      setEnCours(false)
      if (champ.current) champ.current.value = ''
    }
  }

  async function oter() {
    setEnCours(true)
    setErreur('')
    const resultat = await retirerLogo()
    if (resultat.erreur) setErreur(resultat.erreur)
    else setChemin('')
    setEnCours(false)
  }

  return (
    <div className="champ plein">
      <span className="etiquette">Logo</span>
      <input
        ref={champ}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        aria-label={chemin ? 'Remplacer le logo' : 'Ajouter un logo'}
        onChange={(e) => envoyer(e.target.files?.[0])}
      />
      {chemin ? (
        <div className="ligne">
          {/* Le logo vient du casier privé : il passe par l'application, pas par l'optimiseur d'images. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/mes-informations/logo?v=${encodeURIComponent(chemin.slice(-12))}`} alt="Logo actuel" className="apercu-logo" />
          <button type="button" className={classeBouton('secondaire', 'bas')} onClick={() => champ.current?.click()} disabled={enCours}>
            {enCours ? 'Envoi en cours…' : 'Remplacer le logo'}
          </button>
          <button type="button" className="lien-action" onClick={oter} disabled={enCours}>
            Retirer
          </button>
        </div>
      ) : (
        <button type="button" className="ajout-logo" onClick={() => champ.current?.click()} disabled={enCours}>
          <Icone nom="televerser" />
          {enCours ? 'Envoi en cours…' : 'Ajouter un logo'}
        </button>
      )}
      {erreur && <Message genre="erreur">{erreur}</Message>}
    </div>
  )
}
