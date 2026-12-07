'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { poserTauxDuJour } from '@/app/(app)/mes-informations/meta/actions'

// Le budget par jour d'un envoi à Meta, dans la devise du compte, avec ce qu'il vaut pour moi seul :
// en dollars (taux du jour), ce qu'il me coûte en DA, ce qu'il représente au taux du bon de commande, et la durée du budget prévu.
// Cette page n'est vue que par moi : jamais par un client.
const nombre = (v: number, max = 2) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: max }).format(v).replace(/ /g, ' ')

export function BudgetJourMeta({
  id,
  label,
  defaut,
  devise,
  unite,
  valeur,
  tauxMien,
  coutDollar,
  tauxBc,
  totalUsd,
}: {
  id: string
  label: string
  defaut: string
  devise: string
  unite: string
  valeur: number | null
  tauxMien: boolean
  coutDollar: number | null
  tauxBc: number | null
  totalUsd: number | null
}) {
  const [saisie, setSaisie] = useState(defaut)
  const [modif, setModif] = useState(false)
  const [taux, setTaux] = useState(valeur ? String(valeur).replace('.', ',') : '')
  const [erreur, setErreur] = useState('')
  const [enCours, demarrer] = useTransition()
  const router = useRouter()
  // Mon taux, posé d'ici : il vaut à partir d'aujourd'hui, puis la page se recalcule.
  const enregistrer = () =>
    demarrer(async () => {
      const r = await poserTauxDuJour(devise, taux)
      if (r.erreur) setErreur(r.erreur)
      else {
        setErreur('')
        setModif(false)
        router.refresh()
      }
    })
  const montant = Number(saisie.replace(/\s/g, '').replace(',', '.'))
  const ok = Number.isFinite(montant) && montant > 0
  const usdJour = ok && valeur ? montant * valeur : null
  return (
    <div className="champ moyen">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} inputMode="decimal" required value={saisie} onChange={(e) => setSaisie(e.target.value)} />
      <div className="budget-jour-calcul">
        {devise !== 'USD' &&
          (modif ? (
            <span className="ligne" style={{ gap: 6, alignItems: 'center' }}>
              1 {unite} =
              <input aria-label={`Ton taux : 1 ${unite} en dollars`} inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} style={{ width: 110, height: 30, padding: '0 8px', borderRadius: 8, fontSize: 12 }} />$
              <button type="button" className="lien fort petit" disabled={enCours} onClick={enregistrer}>
                {enCours ? 'Enregistrement…' : 'Enregistrer'}
              </button>
              <button type="button" className="lien petit" onClick={() => setModif(false)}>
                Annuler
              </button>
            </span>
          ) : (
            <span>
              Taux : 1 {unite} = {valeur ? `${nombre(valeur, 5)} $` : 'inconnu'} {valeur ? (tauxMien ? '(ton taux)' : '(marché du jour)') : ''}{' '}
              <button type="button" className="lien fort petit" onClick={() => setModif(true)}>
                Modifier
              </button>
            </span>
          ))}
        {erreur && <span role="alert">{erreur}</span>}
        {modif && <span>Ton taux vaut à partir d’aujourd’hui, pour cette devise, comme dans Mes informations, Meta.</span>}
        {usdJour !== null && (
          <>
            <span>
              Soit <b>{nombre(usdJour)} $</b> par jour
              {totalUsd ? `, le budget prévu (${nombre(totalUsd)} $) dure environ ${nombre(totalUsd / usdJour, 0)} jours` : ''}
            </span>
            {coutDollar ? (
              <span>
                Ton coût : <b>{nombre(usdJour * coutDollar, 0)} DA</b> par jour (1 $ = {nombre(coutDollar)} DA)
              </span>
            ) : null}
            {tauxBc ? (
              <span>
                Au taux du bon de commande : {nombre(usdJour * tauxBc, 0)} DA par jour (1 $ = {nombre(tauxBc)} DA)
              </span>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
