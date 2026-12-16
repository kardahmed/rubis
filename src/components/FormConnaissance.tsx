'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { corrigerConnaissance } from '@/app/(app)/nigrou/connaissances/actions'
import { PREUVES, type Connaissance, type Preuve } from '@/lib/connaissances'
import { Champ, Message, Segment, classeBouton } from './ui'

// Corriger une connaissance de Nigrou (maquette validée le 16/12/2026) : ses phrases, sa preuve, ses sources.
export function FormConnaissance({ k }: { k: Connaissance }) {
  const [etat, action, enCours] = useActionState(corrigerConnaissance, {})
  const v = (cle: keyof Connaissance) => etat.valeurs?.[cle] ?? String(k[cle] ?? '')
  const zone = (cle: 'phrase' | 'dit' | 'change' | 'ne_dit_pas' | 'usage', label: string, lignes: number, max: number) => (
    <div className="champ plein">
      <label htmlFor={cle} className="etiquette">
        {label}
      </label>
      <textarea id={cle} name={cle} className="saisie" rows={lignes} maxLength={max} defaultValue={v(cle)} />
    </div>
  )
  return (
    <form action={action} className="pile" style={{ gap: 16 }}>
      <div>
        <h1>Corriger la connaissance</h1>
        <p className="sous">Nigrou s’en sert telle que tu l’écris ici, une fois validée.</p>
      </div>
      <input type="hidden" name="id" value={k.id} />
      <div className="rangee">
        <Champ id="titre" label="Titre" maxLength={160} defaultValue={v('titre')} />
      </div>
      <div className="rangee">{zone('phrase', 'Ce que Nigrou sait', 2, 500)}</div>
      <Segment nom="preuve" label="Preuve" options={(Object.keys(PREUVES) as Preuve[]).map((p) => [p, PREUVES[p].nom] as [string, string])} valeur={etat.valeurs?.preuve ?? k.preuve} />
      <div className="rangee">
        <Champ id="source_nom" label="Source" maxLength={200} defaultValue={v('source_nom')} />
        <Champ id="source_date" label="Date de la source" taille="moyen" maxLength={60} defaultValue={v('source_date')} />
      </div>
      <div className="rangee">
        <Champ id="source_url" label="Lien de la source" type="url" inputMode="url" placeholder="https://" maxLength={600} defaultValue={v('source_url')} />
      </div>
      <div className="rangee">{zone('dit', 'Ce que dit la source', 3, 2000)}</div>
      <div className="rangee">{zone('change', 'Ce que ça change pour tes campagnes', 2, 2000)}</div>
      <div className="rangee">{zone('ne_dit_pas', 'Ce que ça ne dit pas', 3, 2000)}</div>
      <div className="rangee">
        <Champ id="contre_nom" label="Deuxième source, celle qui nuance" maxLength={200} defaultValue={v('contre_nom')} />
        <Champ id="contre_url" label="Son lien" type="url" inputMode="url" placeholder="https://" maxLength={600} defaultValue={v('contre_url')} />
      </div>
      <div className="rangee">{zone('usage', 'Ce que Nigrou en fera', 2, 2000)}</div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href={`/nigrou/connaissances?k=${k.id}`} className={classeBouton()} scroll={false}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          {enCours ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  )
}
