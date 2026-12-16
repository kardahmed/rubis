'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { piloterMeta, type EtatPilote } from '@/app/(app)/media-buying/actions'
import { Icone, Message, classeBouton } from './ui'

// Allumer ou mettre en pause un ad set ou une pub chez Meta, depuis Media buying (16/12/2026).
// Avant : ce que Meta dit à l'instant. Après : ce que Meta dit à la relecture, avec l'heure. Jamais « c'est fait » sans relecture.
export function FormPiloterMeta({
  niveau,
  id,
  nom,
  chemin,
  vers,
  diffusion,
  luA,
  probleme,
  parentEteint,
  retour,
}: {
  niveau: 'adset' | 'ad'
  id: string
  nom: string
  chemin: string
  // Ce que le bouton fera : mettre en pause, ou allumer. Vide : rien à faire d'ici (archivé, supprimé, Meta injoignable).
  vers: 'PAUSED' | 'ACTIVE' | ''
  diffusion: string
  luA: string
  probleme: string
  // À l'allumage : sa campagne ou son ad set est en pause, il ne diffusera pas tout de suite.
  parentEteint: string
  retour: string
}) {
  const [etat, action, enCours] = useActionState<EtatPilote, FormData>(piloterMeta, {})
  const ad = niveau === 'ad'
  const quoi = ad ? 'la pub' : 'l’ad set'
  const titre = vers === 'ACTIVE' ? `Allumer ${quoi}` : `Mettre ${quoi} en pause`
  const fermer = (
    <Link href={retour} className={classeBouton()} scroll={false}>
      Fermer
    </Link>
  )
  if (etat.fait) {
    const enPause = etat.fait.vers === 'PAUSED'
    return (
      <>
        <div>
          <h1>{enPause ? 'En pause chez Meta' : 'Allumé chez Meta'}</h1>
          <p className="sous" style={{ overflowWrap: 'anywhere' }}>
            {nom}
          </p>
        </div>
        <Message genre="ok">
          Vérifié sur Meta à {etat.fait.heure} : {enPause ? (ad ? 'la pub est en pause, elle ne diffuse plus.' : 'l’ad set est en pause, ses pubs ne diffusent plus.') : `Meta dit « ${etat.fait.diffusion} ».`}
        </Message>
        {!enPause && etat.fait.etat !== 'ACTIVE' && (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>{ad ? 'La pub est allumée' : 'L’ad set est allumé'}, mais Meta ne diffuse pas encore : « {etat.fait.diffusion} ».</span>
          </p>
        )}
        <p className="sous">Rien n’est supprimé : tu peux {enPause ? 'rallumer' : 'remettre en pause'} quand tu veux. Le changement est noté dans le journal de Nigrou.</p>
        <div className="actions">{fermer}</div>
      </>
    )
  }
  return (
    <>
      <div>
        <h1>{titre}</h1>
        <p className="sous" style={{ overflowWrap: 'anywhere' }}>
          {chemin}
        </p>
      </div>
      <div className="deux-lignes" style={{ gap: 4 }}>
        <span className="fort" style={{ overflowWrap: 'anywhere' }}>
          {nom}
        </span>
        {diffusion && (
          <span className="petit">
            Chez Meta, à {luA} : {diffusion}
          </span>
        )}
      </div>
      {probleme && <Message genre="erreur">{probleme}</Message>}
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {vers && (
        <p className="sous">
          {vers === 'PAUSED'
            ? `${ad ? 'Elle' : 'Il'} s’arrête de diffuser. Rien n’est supprimé : tu peux ${ad ? 'la' : 'le'} rallumer quand tu veux.`
            : parentEteint
              ? `${ad ? 'Elle sera allumée' : 'Il sera allumé'}, mais ${parentEteint} : rien ne diffusera tant que ce n’est pas rallumé.`
              : `${ad ? 'Elle' : 'Il'} repart en diffusion.`}{' '}
          Rubis envoie l’ordre à Meta, puis relit Meta pour te dire si c’est vraiment fait.
        </p>
      )}
      <form action={action} className="actions">
        <input type="hidden" name="niveau" value={niveau} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="vers" value={vers} />
        <Link href={retour} className={classeBouton()} scroll={false}>
          {vers ? 'Annuler' : 'Fermer'}
        </Link>
        {vers && (
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            {enCours ? 'Meta répond…' : vers === 'PAUSED' ? 'Mettre en pause chez Meta' : 'Allumer chez Meta'}
          </button>
        )}
      </form>
    </>
  )
}
