'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerAdSet, supprimerDuPlan } from '@/app/(app)/ads/actions'
import { nomAdSet, objectifCalcule, trouverObjectif } from '@/lib/ads'
import { lireCentimes, nombre, saisieCentimes, usd } from '@/lib/format'
import { lireAudience, lirePlacements } from '@/lib/meta'
import type { AudienceDuClient, CiblageDuClient } from '@/lib/donnees-audiences'
import type { AdSet, Campagne } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { ReglagesMeta } from './ReglagesMeta'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  campagne: Campagne
  adset?: AdSet
  retour: string
  // Dans l'éditeur du plan : où revenir après l'enregistrement.
  apres?: string
  // ABO : ce que cet ad set peut encore prendre sur le bon de commande.
  reste?: number
  // Ce que la répartition peut prendre en plus du budget (jusqu'à 100 DA, en dollars).
  marge?: number
  // Meta : le client de la campagne, ses audiences et ses ciblages enregistrés.
  clientId?: string
  audiences?: AudienceDuClient[]
  ciblages?: CiblageDuClient[]
}

function Formulaire({ campagne, adset, retour, reste, marge = 0, clientId, audiences, ciblages, apres }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerAdSet, {})
  const [montant, setMontant] = useState(adset?.budget_usd ? saisieCentimes(adset.budget_usd) : '')
  const abo = campagne.mode === 'abo'
  const depasse = abo && reste !== undefined && lireCentimes(montant) > Math.max(reste + marge, 0) + 0.004
  // L'erreur du budget s'affiche sous sa case, en rouge ; la saisie corrigée l'efface.
  const [vue, setVue] = useState(etat)
  const [touche, setTouche] = useState(false)
  if (etat !== vue) {
    setVue(etat)
    setTouche(false)
  }
  const erreurBudget = depasse
    ? `Il reste ${usd(Math.max(reste ?? 0, 0))} à répartir sur ce budget : l’ad set ne peut pas dépasser.`
    : etat.champ === 'budget_usd' && !touche ? etat.erreur : ''
  const o = trouverObjectif(campagne.objectif)
  const ordre = adset?.ordre ?? Math.max(0, ...campagne.adsets.map((a) => a.ordre)) + 1
  const prevu = abo ? objectifCalcule(lireCentimes(montant), campagne.cout, campagne.cpm) : null
  // Meta : l'audience et les placements comme dans le Gestionnaire de publicités. Les autres plateformes gardent un ciblage écrit.
  const meta = campagne.plateforme === 'Meta'
  const a = lireAudience(adset?.audience, campagne.zone)
  const pl = lirePlacements(adset?.placements)
  return (
    <>
      <div>
        <h1>{adset ? 'Modifier l’ad set' : 'Ajouter un ad set'}</h1>
        <p className="sous" style={{ overflowWrap: 'anywhere' }}>
          {nomAdSet(campagne.nom, ordre)}
        </p>
      </div>
      <form action={action}>
        {apres && <input type="hidden" name="apres" value={apres} />}
        <input type="hidden" name="campagne_id" value={campagne.id} />
        {adset && <input type="hidden" name="id" value={adset.id} />}
        {meta ? (
          <ReglagesMeta
            lieu={campagne.lieu ?? ''}
            objectif={campagne.objectif}
            audience={{ ...a, lieux: etat.valeurs?.lieux ?? a.lieux }}
            placements={pl}
            audiencesDispo={audiences}
            ciblages={ciblages}
            clientCiblage={clientId}
            lienCreer={clientId ? `/mes-informations/meta/audiences/nouvelle?client=${clientId}` : undefined}
          />
        ) : (
          <div className="rangee">
            <Champ id="ciblage" label="Ciblage" maxLength={200} placeholder="Familles, 28 à 45 ans" defaultValue={etat.valeurs?.ciblage ?? adset?.ciblage ?? ''} required />
          </div>
        )}
        {abo ? (
          <>
            <div className="rangee">
              <Champ id="budget_usd" montant label="Budget de l’ad set" taille="moyen" droite unite="$" inputMode="decimal" maxLength={12} value={montant} onChange={(e) => {
                setMontant(e.target.value)
                setTouche(true)
              }} required aria-invalid={erreurBudget ? true : undefined} />
            </div>
            {erreurBudget && <p className="erreur-champ">{erreurBudget}</p>}
            <div className="encart">
              <span className="fort">Objectif calculé</span>
              <span className="montant">{prevu ? `${nombre(prevu)} ${o?.resultats ?? ''}` : '—'}</span>
            </div>
          </>
        ) : (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Campagne en CBO : le budget et l’objectif calculé sont sur la campagne.</span>
          </p>
        )}
        {etat.erreur && etat.champ !== 'budget_usd' && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={apres ?? retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || depasse}>
            <Icone nom="coche" />
            {adset ? 'Enregistrer l’ad set' : 'Ajouter l’ad set'}
          </button>
        </div>
      </form>
      {adset && campagne.etat === 'alancer' && (
        <form action={supprimerDuPlan}>
          {apres && <input type="hidden" name="apres" value={apres.replace(/&(adset|ad)=[^&]*/g, '')} />}
          <input type="hidden" name="campagne_id" value={campagne.id} />
          <input type="hidden" name="adset_id" value={adset.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cet ad set et ses ads
          </button>
        </form>
      )}
    </>
  )
}

export function FormAdSet(props: Props) {
  if (props.adset) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
