'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { piloterTiktok, type EtatPiloteTiktok } from '@/app/(app)/media-buying/actions'
import { Icone, Message, classeBouton } from './ui'

// Allumer ou mettre en pause un ad set ou une pub chez TikTok, depuis Media buying (lot D, maquette validée le 24/12/2026),
// comme Meta. Avant : ce que TikTok dit à l'instant. Après : ce que TikTok dit à la relecture, avec l'heure.
export function FormPiloterTiktok({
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
  niveau: 'adgroup' | 'ad'
  id: string
  nom: string
  chemin: string
  // Ce que le bouton fera : mettre en pause, ou allumer. Vide : rien à faire d'ici (supprimé, TikTok injoignable).
  vers: 'DISABLE' | 'ENABLE' | ''
  diffusion: string
  luA: string
  probleme: string
  // À l'allumage : sa campagne ou son ad set est en pause, il ne diffusera pas tout de suite.
  parentEteint: string
  retour: string
}) {
  const [etat, action, enCours] = useActionState<EtatPiloteTiktok, FormData>(piloterTiktok, {})
  const ad = niveau === 'ad'
  const quoi = ad ? 'la pub' : 'l’ad set'
  const titre = vers === 'ENABLE' ? `Allumer ${quoi}` : `Mettre ${quoi} en pause`
  if (etat.fait) {
    const enPause = etat.fait.vers === 'DISABLE'
    return (
      <>
        <div>
          <h1>{enPause ? 'En pause chez TikTok' : ad ? 'Allumée chez TikTok' : 'Allumé chez TikTok'}</h1>
          <p className="sous" style={{ overflowWrap: 'anywhere' }}>
            {nom}
          </p>
        </div>
        <Message genre="ok">
          Vérifié sur TikTok à {etat.fait.heure} : {enPause ? (ad ? 'la pub est en pause, elle ne diffuse plus.' : 'l’ad set est en pause, ses pubs ne diffusent plus.') : `TikTok dit « ${etat.fait.diffusion} ».`}
        </Message>
        {!enPause && !etat.fait.diffuse && (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>
              {ad ? 'La pub est allumée' : 'L’ad set est allumé'}, mais TikTok ne diffuse pas encore : « {etat.fait.diffusion} ».
            </span>
          </p>
        )}
        <p className="sous">Rien n’est supprimé : tu peux {enPause ? 'rallumer' : 'remettre en pause'} quand tu veux. Le changement est noté dans le journal de Nigrou.</p>
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Fermer
          </Link>
        </div>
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
            Chez TikTok, à {luA} : {diffusion}
          </span>
        )}
      </div>
      {probleme && <Message genre="erreur">{probleme}</Message>}
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {vers && (
        <p className="sous">
          {vers === 'DISABLE'
            ? `${ad ? 'Elle' : 'Il'} s’arrête de diffuser. Rien n’est supprimé : tu peux ${ad ? 'la' : 'le'} rallumer quand tu veux.`
            : parentEteint
              ? `${ad ? 'Elle sera allumée' : 'Il sera allumé'}, mais ${parentEteint} : rien ne diffusera tant que ce n’est pas rallumé.`
              : `${ad ? 'Elle' : 'Il'} repart en diffusion.`}{' '}
          Rubis envoie l’ordre à TikTok, puis relit TikTok pour te dire si c’est vraiment fait.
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
            {enCours ? 'TikTok répond…' : vers === 'DISABLE' ? 'Mettre en pause chez TikTok' : 'Allumer chez TikTok'}
          </button>
        )}
      </form>
    </>
  )
}
