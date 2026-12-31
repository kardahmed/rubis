'use client'

// Le dialogue de transfert d'un client entre l'auto-entreprise et la LLC (31/12/2026) : ce qui part avec lui, ce qui reste, la
// devise d'arrivée (vers la LLC) et le taux pour convertir les montants.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { transfererVersAe, transfererVersLlc } from '@/app/(app)/llc/transfert-actions'
import type { Apercu } from '@/lib/donnees-transferts'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  sens: 'vers_llc' | 'vers_ae'
  id: string
  nom: string
  apercu: Apercu
  // Vers l'auto-entreprise : la devise du client de la LLC, fixe.
  devise?: 'USD' | 'EUR'
  tauxDollar: number | null
  reprises: string[]
  retour: string
}

const Liste = ({ titre, lignes, vide }: { titre: string; lignes: Apercu['partent']; vide: string }) => (
  <div className="pile" style={{ gap: 6 }}>
    <span className="fort">{titre}</span>
    {lignes.length === 0 ? (
      <span className="sous">{vide}</span>
    ) : (
      lignes.map((l) => (
        <div key={l.label} className="deux-lignes">
          <span>{l.label}</span>
          {l.detail && <span className="petit">{l.detail}</span>}
        </div>
      ))
    )}
  </div>
)

export function FormTransfert({ sens, id, nom, apercu, devise: fixe, tauxDollar, reprises, retour }: Props) {
  const [etat, action, enCours] = useActionState(sens === 'vers_llc' ? transfererVersLlc : transfererVersAe, {})
  const [devise, setDevise] = useState<'USD' | 'EUR'>(fixe ?? 'USD')
  const unite = devise === 'EUR' ? '€' : '$'
  const defaut = devise === 'USD' && tauxDollar ? String(tauxDollar).replace('.', ',') : ''
  return (
    <>
      <div>
        <h1>{sens === 'vers_llc' ? 'Transférer vers la LLC' : 'Transférer vers l’auto-entreprise'}</h1>
        <p className="sous">{nom}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="client_id" value={id} />
        <div className="bloc pile" style={{ padding: '14px 18px', gap: 14 }}>
          <Liste titre="Part avec lui" lignes={apercu.partent} vide="Rien d’autre que sa fiche." />
          <Liste titre={sens === 'vers_llc' ? 'Reste dans l’auto-entreprise' : 'Reste dans la LLC'} lignes={apercu.restent} vide="Rien." />
          {reprises.length > 0 && <Liste titre="Repris sur sa fiche" lignes={reprises.map((r) => ({ label: r, detail: '' }))} vide="" />}
        </div>
        {sens === 'vers_llc' && (
          <div className="rangee">
            <fieldset className="champ">
              <legend>Devise dans la LLC</legend>
              <div className="segment controle">
                {(['USD', 'EUR'] as const).map((d) => (
                  <label key={d}>
                    <input type="radio" name="devise" value={d} checked={devise === d} onChange={() => setDevise(d)} />
                    {d === 'USD' ? 'Dollars ($)' : 'Euros (€)'}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}
        <div className="rangee">
          <Champ key={devise} id="taux" label={`Dinars pour 1 ${unite}`} taille="court" droite inputMode="decimal" defaultValue={etat.valeurs?.taux ?? defaut} required />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="cycle" />
            Transférer
          </button>
        </div>
      </form>
    </>
  )
}
