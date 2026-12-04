'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerComptePub } from '@/app/(app)/ads/actions'
import { DEVISES, PLATEFORMES } from '@/lib/ads'
import { taux as ecrireTaux } from '@/lib/format'
import type { ComptePub } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, classeBouton } from './ui'

function Formulaire({ compte }: { compte?: ComptePub }) {
  const [etat, action, enCours] = useActionState(enregistrerComptePub, {})
  const [devise, setDevise] = useState(compte?.devise ?? 'Dollar')
  const enDollar = devise.trim().toLowerCase() === 'dollar' || !devise.trim()
  return (
    <>
      <h1>{compte ? 'Modifier le compte pub' : 'Ajouter un compte pub'}</h1>
      <form action={action}>
        {compte && <input type="hidden" name="id" value={compte.id} />}
        <div className="rangee">
          <Champ id="nom" label="Nom du compte" maxLength={60} placeholder="Compte A" defaultValue={etat.valeurs?.nom ?? compte?.nom ?? ''} required />
          <div className="champ">
            <label htmlFor="plateforme">Plateforme</label>
            <select id="plateforme" name="plateforme" className="choix" defaultValue={etat.valeurs?.plateforme ?? compte?.plateforme ?? PLATEFORMES[0]} required>
              {PLATEFORMES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="rangee">
          <Champ id="devise" label="Devise du compte" maxLength={30} list="devises" autoComplete="off" value={devise} onChange={(e) => setDevise(e.target.value)} required />
          <datalist id="devises">
            {DEVISES.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          {!enDollar && (
            <Champ
              id="taux_dollar"
              label={`${devise.trim()} pour 1 dollar`}
              droite
              inputMode="decimal"
              maxLength={12}
              defaultValue={etat.valeurs?.taux_dollar ?? (compte?.taux_dollar ? ecrireTaux(compte.taux_dollar) : '')}
              required
            />
          )}
        </div>
        {!enDollar && (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Ce taux ramène au dollar ce que tu dépenses sur ce compte. Mets-le à jour quand il change.</span>
          </p>
        )}
        {compte && (
          <label className="ligne" style={{ gap: 8 }}>
            <input type="checkbox" name="ferme" defaultChecked={Boolean(compte.ferme_le)} style={{ width: 18, height: 18 }} />
            Compte fermé : il n’est plus proposé pour une nouvelle campagne
          </label>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/mes-informations/comptes-pub" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer le compte
          </button>
        </div>
      </form>
    </>
  )
}

export function FormComptePub({ compte }: { compte?: ComptePub }) {
  if (compte) return <Formulaire compte={compte} />
  return (
    <ANeuf>
      <Formulaire />
    </ANeuf>
  )
}
