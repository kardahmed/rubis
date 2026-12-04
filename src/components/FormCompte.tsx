'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { choisirCompte } from '@/app/(app)/ads/actions'
import { Pastille } from './pastilles'
import { Icone, Message, classeBouton } from './ui'

export type OptionCompte = {
  id: string
  nom: string
  devise: string
  actuel: boolean
  // « CPM réel 0,85 $ », ou le coût de la période quand aucun résultat n'est encore importé.
  cout: string
  // Ce que le budget de la campagne donnerait à ce coût : « 1 176 000 impressions ».
  resultats: string
  moinsCher: boolean
  // Sans coût de la période réglé, le compte ne peut pas être choisi : l'objectif ne se calcule pas.
  choisissable: boolean
}

// Fenêtre « Choisir le compte pub » d'une campagne : les comptes de sa plateforme, du moins cher au plus cher.
export function FormCompte({ campagneId, sous, options, modifiable, retour }: { campagneId: string; sous: string; options: OptionCompte[]; modifiable: boolean; retour: string }) {
  const [etat, action, enCours] = useActionState(choisirCompte, {})
  return (
    <>
      <div>
        <h1>Choisir le compte pub</h1>
        <p className="sous">{sous}</p>
      </div>
      <form action={action} className="pile">
        <input type="hidden" name="id" value={campagneId} />
        {options.length === 0 ? (
          <p className="sous">Aucun compte ouvert pour cette plateforme. Ajoute-le dans Mes informations, « Comptes pub et coûts ».</p>
        ) : (
          <div className="options">
            {options.map((o) => (
              <label key={o.id}>
                <input type="radio" name="compte_id" value={o.id} defaultChecked={o.actuel} disabled={!modifiable || !o.choisissable} />
                <span className="deux-lignes">
                  <span className="ligne" style={{ gap: 8 }}>
                    <span className="fort">{o.nom}</span>
                    {o.moinsCher && (
                      <Pastille genre="ok" icone="coche">
                        Le moins cher
                      </Pastille>
                    )}
                  </span>
                  <span className="petit">
                    {o.devise}
                    {o.actuel ? ', compte actuel de la campagne' : ''}
                  </span>
                </span>
                <span className="deux-lignes" style={{ alignItems: 'flex-end', textAlign: 'right' }}>
                  <span className="fort">{o.cout}</span>
                  <span className="petit">{o.resultats}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Coût réel constaté sur chaque compte ce trimestre, en dollars au taux du compte. Sans résultat importé, c’est ton coût de la période.</span>
        </p>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>
            {modifiable
              ? 'L’objectif calculé de la campagne suit ton coût de la période du compte choisi.'
              : 'Cette campagne est lancée : elle ne change plus de compte. Pour un autre compte, c’est « Arrêter et relancer ».'}
          </span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            {modifiable ? 'Annuler' : 'Fermer'}
          </Link>
          {modifiable && options.length > 0 && (
            <button type="submit" className={classeBouton('principal')} disabled={enCours}>
              <Icone nom="coche" />
              Choisir ce compte
            </button>
          )}
        </div>
      </form>
    </>
  )
}
