'use client'

// Le dialogue de transfert d'une facture émise d'une entité à l'autre (31/12/2026) : ce qui se passe, le taux, et le compte qui
// reçoit ses encaissements s'il y en a.
import Link from 'next/link'
import { useActionState } from 'react'
import { transfererFactureVersAe, transfererFactureVersLlc } from '@/app/(app)/llc/transfert-actions'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  sens: 'vers_llc' | 'vers_ae'
  id: string
  numero: string
  // Ce qui se passe, ligne par ligne.
  etapes: string[]
  unite: '$' | '€'
  tauxDefaut: number | null
  // Le compte d'arrivée de ses encaissements : obligatoire vers la LLC s'il y en a, facultatif vers l'auto-entreprise.
  comptes: { id: string; nom: string }[]
  encaissements: boolean
  retour: string
}

export function FormTransfertFacture({ sens, id, numero, etapes, unite, tauxDefaut, comptes, encaissements, retour }: Props) {
  const [etat, action, enCours] = useActionState(sens === 'vers_llc' ? transfererFactureVersLlc : transfererFactureVersAe, {})
  const compteRequis = sens === 'vers_llc' && encaissements
  return (
    <>
      <div>
        <h1>{sens === 'vers_llc' ? 'Transférer la facture vers la LLC' : 'Transférer la facture vers l’auto-entreprise'}</h1>
        <p className="sous">Facture {numero}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="facture_id" value={id} />
        <div className="bloc pile" style={{ padding: '14px 18px', gap: 8 }}>
          {etapes.map((e) => (
            <span key={e}>{e}</span>
          ))}
        </div>
        <div className="rangee">
          <Champ id="taux" label={`Dinars pour 1 ${unite}`} taille="court" droite inputMode="decimal" defaultValue={etat.valeurs?.taux ?? (tauxDefaut ? String(tauxDefaut).replace('.', ',') : '')} required />
          {encaissements && (
            <div className="champ">
              <label htmlFor="compte_id">{sens === 'vers_llc' ? 'Compte de la LLC qui les reçoit' : 'Compte qui les reçoit'}</label>
              <select id="compte_id" name="compte_id" className="choix" defaultValue={etat.valeurs?.compte_id ?? (comptes.length === 1 && compteRequis ? comptes[0].id : '')} required={compteRequis}>
                <option value="">{compteRequis ? 'Choisir un compte' : 'Aucun'}</option>
                {comptes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || (compteRequis && comptes.length === 0)}>
            <Icone nom="cycle" />
            Transférer
          </button>
        </div>
      </form>
    </>
  )
}
