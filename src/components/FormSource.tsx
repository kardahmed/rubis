'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { ajouterSource } from '@/app/(app)/nigrou/connaissances/actions'
import { Champ, Message, classeBouton } from './ui'

// « Ajouter une source » (maquette validée le 16/12/2026) : un lien ou un texte. Nigrou le lit et propose ce qu'il en garde.
export function FormSource({ cle }: { cle: boolean }) {
  const [etat, action, enCours] = useActionState(ajouterSource, {})
  return (
    <form action={action} className="pile" style={{ gap: 16 }}>
      <div>
        <h1>Ajouter une source</h1>
        <p className="sous">Un lien ou un texte. Nigrou le lit et te propose ce qu’il en garde, avec ce que la source ne dit pas. Rien n’est validé sans toi.</p>
      </div>
      {!cle && <Message genre="erreur">Il manque la clé de l’IA (ANTHROPIC_API_KEY) dans les variables de l’hébergement : Nigrou ne peut pas encore lire une source.</Message>}
      <div className="rangee">
        <Champ id="lien" label="Lien de la source" type="url" inputMode="url" placeholder="https://" maxLength={600} defaultValue={etat.valeurs?.lien ?? ''} />
      </div>
      <div className="rangee">
        <div className="champ plein">
          <label htmlFor="texte" className="etiquette">
            Ou le texte de la source
          </label>
          <textarea id="texte" name="texte" className="saisie" rows={8} maxLength={60000} defaultValue={etat.valeurs?.texte ?? ''} placeholder="Colle ici le texte de l’article ou de la page d’aide" />
        </div>
      </div>
      <p className="remarque">
        <span>Certains sites refusent d’être ouverts par Rubis (l’aide de Meta, par exemple) : dans ce cas, colle le texte, et garde le lien pour que la source reste affichée.</span>
      </p>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href="/nigrou/connaissances" className={classeBouton()} scroll={false}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours || !cle} aria-busy={enCours}>
          {enCours ? 'Nigrou lit la source…' : 'Lire la source'}
        </button>
      </div>
    </form>
  )
}
