'use client'

import { useActionState } from 'react'
import { enregistrerLimites } from '@/app/(app)/ads/actions'
import { PLATEFORMES, limiteDe, type Limites } from '@/lib/ads'
import { nombre } from '@/lib/format'
import { Icone, Message, classeBouton } from './ui'

// Ce que dit chaque plateforme (vérifié le 04/12/2026 sur leurs pages officielles) : [son vocabulaire, ad sets par campagne, ads par ad set].
const REPERES: Record<string, [string, string, string]> = {
  Meta: ['Ad set, ad', 'Pas de limite par campagne (5 000 à 6 000 par compte)', '50 ads non archivées'],
  TikTok: ['Elle dit « ad group »', '999', '50'],
  'Google Ads': ['Elle dit « groupe d’annonces »', '20 000 (100 pour App et Local)', '50 annonces texte actives'],
  Snapchat: ['Ad set, ad', '250, à revérifier', '100, à revérifier'],
  LinkedIn: ['Ad set, ad', '2 000', '100, dont 15 actives'],
  YouTube: ['S’achète dans Google Ads', '20 000, comme Google Ads', '50, comme Google Ads'],
}

export function FormLimites({ limites }: { limites: Limites }) {
  const [etat, action, enCours] = useActionState(enregistrerLimites, {})
  const valeur = (n: number | null) => (n === null ? '' : nombre(n))
  return (
    <form action={action} className="pile">
      <div className="tableau bloc">
        <table style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th scope="col">Plateforme</th>
              <th scope="col" className="num">
                Ad sets par campagne, ta limite
              </th>
              <th scope="col">Limite de la plateforme</th>
              <th scope="col" className="num">
                Ads par ad set, ta limite
              </th>
              <th scope="col">Limite de la plateforme</th>
            </tr>
          </thead>
          <tbody>
            {PLATEFORMES.map((p, i) => {
              const [adsets, ads] = limiteDe(limites, p)
              return (
                <tr key={p}>
                  <td>
                    <div className="deux-lignes">
                      <span className="fort">{p}</span>
                      <span className="petit">{REPERES[p][0]}</span>
                    </div>
                  </td>
                  <td className="num">
                    <input name={`adsets-${i}`} aria-label={`Ad sets par campagne, ${p}`} className="saisie droite" style={{ width: 120 }} inputMode="numeric" maxLength={9} defaultValue={etat.valeurs?.[`adsets-${i}`] ?? valeur(adsets)} />
                  </td>
                  <td className="sous">{REPERES[p][1]}</td>
                  <td className="num">
                    <input name={`ads-${i}`} aria-label={`Ads par ad set, ${p}`} className="saisie droite" style={{ width: 120 }} inputMode="numeric" maxLength={9} defaultValue={etat.valeurs?.[`ads-${i}`] ?? valeur(ads)} />
                  </td>
                  <td className="sous">{REPERES[p][2]}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Un champ vide veut dire : pas de limite. Rubis compte les ad sets et les ads de chaque plan média, et bloque l’ajout au-dessus de ta limite.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Certaines plateformes ont aussi des limites par compte (TikTok, LinkedIn) ou par Page (Meta). Rubis ne les compte pas.</span>
      </p>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}
      <div className="actions">
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="coche" />
          Enregistrer
        </button>
      </div>
    </form>
  )
}
