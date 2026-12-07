'use client'

import { useState } from 'react'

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
  const montant = Number(saisie.replace(/\s/g, '').replace(',', '.'))
  const ok = Number.isFinite(montant) && montant > 0
  const usdJour = ok && valeur ? montant * valeur : null
  return (
    <div className="champ moyen">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} inputMode="decimal" required value={saisie} onChange={(e) => setSaisie(e.target.value)} />
      <div className="budget-jour-calcul">
        {devise !== 'USD' && (
          <span>
            Taux : 1 {unite} = {valeur ? `${nombre(valeur, 5)} $` : 'inconnu'} {valeur ? (tauxMien ? '(ton taux)' : '(marché du jour)') : ''}
          </span>
        )}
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
