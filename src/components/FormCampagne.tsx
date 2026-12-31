'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerCampagne, supprimerCampagne } from '@/app/(app)/ads/actions'
import { PAYS, PLATEFORMES, champsDemande, cleObjectif, coutDuPrix, ecrirePrix, jourDemande, lirePrix, lireZone, nomCampagne, nomCout, objectifCalcule, trouverObjectif } from '@/lib/ads'
import { cleDuPlan, direCout } from '@/lib/reperes'
import { lireCentimes, nombre, saisieCentimes, usd } from '@/lib/format'
import type { Campagne, ComptePub, CoutPeriode, Demande, Etat } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { ChoixObjectif } from './ChoixObjectif'
import { ChoixZones } from './ChoixZones'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

type Props = {
  // Le budget de la campagne : son nom (« BC 2026-003 »), la date qui entre dans le nom de la campagne (le jour où elle est ajoutée),
  // et ce qui reste à répartir (sans cette campagne).
  // « marge » : ce que la répartition peut prendre en plus du budget (jusqu'à 100 DA, en dollars).
  // « taux » : ce que vaut 1 $ de pub pour ce client, en dinars de son budget (budget vendu ÷ vrai budget pub en dollars).
  budget: { id: string; nom: string; date: string; reste: number; marge?: number; retour: string; taux: number }
  comptes: ComptePub[]
  couts: CoutPeriode[]
  // Le dernier prix client fait à ce client, par objectif de performance, et la campagne qui le porte.
  prixConnus: Record<string, { prix: number; campagne: string }>
  campagne?: Campagne
  // La demande du client d'où vient la campagne : elle préremplit la fenêtre, et quitte « À valider » à l'enregistrement.
  demande?: Demande
  // Numéro d'ordre que prendra une nouvelle campagne.
  ordre: number
  // Dans l'éditeur du plan : où revenir après l'enregistrement.
  apres?: string
  // Mes repères maison (ligne 7) : ce que mes campagnes passées ont coûté pour cet objectif et ce pays.
  reperes?: { cle: string; bon: number; cher: number; n: number; pays: string }[]
}

function Formulaire({ budget, comptes, couts, prixConnus, campagne, demande, ordre, apres, reperes = [] }: Props) {
  const voulu = demande ? champsDemande(demande.texte) : {}
  const [etat, action, enCours] = useActionState(enregistrerCampagne, {})
  const lancee = Boolean(campagne && campagne.etat !== 'alancer')
  const terminee = campagne?.etat === 'terminee'
  const [plateforme, setPlateforme] = useState<string>(campagne?.plateforme ?? PLATEFORMES.find((p) => p === voulu['Plateforme']) ?? PLATEFORMES[0])
  const demandee = voulu['Objectif de campagne'] && voulu['Objectif de performance'] ? cleObjectif(voulu['Objectif de campagne'], voulu['Objectif de performance']) : ''
  const [objectif, setObjectif] = useState(campagne?.objectif ?? (trouverObjectif(demandee) ? demandee : ''))
  const [compteId, setCompteId] = useState(campagne?.compte_id ?? '')
  const [mode, setMode] = useState<string>(campagne?.mode ?? 'cbo')
  const [montant, setMontant] = useState(campagne && campagne.mode === 'cbo' ? saisieCentimes(campagne.budget_usd) : '')

  // Les comptes de la plateforme choisie (ouverts, ou celui que la campagne a déjà).
  const proposes = comptes.filter((c) => c.plateforme === plateforme && (!c.ferme_le || c.id === campagne?.compte_id))
  const compte = proposes.find((c) => c.id === compteId) ?? (proposes.length === 1 ? proposes[0] : undefined)
  const o = trouverObjectif(objectif)
  const coutRegle = (id: string) => couts.find((x) => x.compte_id === id && x.objectif === objectif)?.cout
  // Le prix client proposé (maquettes validées le 29/12/2026) : celui de la campagne si elle l'a déjà, sinon le dernier prix
  // fait à ce client pour cet objectif. Une campagne lancée garde son prix et son coût.
  const prixDe = (c?: Campagne) => (c && Number(c.prix_client) > 0 ? Number(c.prix_client) : undefined)
  const sienne = campagne && campagne.objectif === objectif ? prixDe(campagne) : undefined
  const connu = prixConnus[objectif]
  // Le repère maison de cet objectif dans le pays de la zone.
  const [zone, setZone] = useState(etat.valeurs?.zone ?? campagne?.zone ?? voulu['Zone'] ?? '')
  const cleRepere = cleDuPlan(objectif, lireZone(zone).inclus, PAYS)
  const repere = reperes.find((r) => r.cle === cleRepere)
  const propose = lancee ? prixDe(campagne) : (sienne ?? connu?.prix)
  const origine = lancee
    ? prixDe(campagne)
      ? 'La campagne est lancée : elle garde son prix.'
      : 'La campagne est lancée sans prix client : son client voit son coût réel.'
    : sienne !== undefined
      ? 'Le prix de cette campagne.'
      : connu
        ? `Dernier prix fait à ce client pour cet objectif, sur ${connu.campagne}.`
        : 'Saisis le prix envoyé au client dans ton plan média.'
  const [prixSaisi, setPrixSaisi] = useState<string | null>(etat.valeurs?.prix ?? null)
  const lu = prixSaisi === null ? undefined : lirePrix(prixSaisi)
  const prix = prixSaisi === null ? propose : lu && lu > 0 ? lu : undefined
  // Le coût prévu en dollars, tiré du prix ; l'objectif se calcule dessus.
  const cout = lancee && campagne ? campagne.cout : prix ? coutDuPrix(prix, budget.taux) : undefined
  const budgetUsd = mode === 'cbo' ? lireCentimes(montant) : (campagne?.adsets ?? []).reduce((s, a) => s + (a.budget_usd ?? 0), 0)
  // Jamais plus que ce qui reste sur le bon de commande : dit tout de suite, et l'enregistrement est bloqué.
  const depasse = budgetUsd > Math.max(budget.reste + (budget.marge ?? 0), 0) + 0.004
  // L'erreur s'affiche sous la case en cause, la case en rouge ; la saisie corrigée l'efface.
  const [vue, setVue] = useState<Etat>(etat)
  const [corrige, setCorrige] = useState<string[]>([])
  if (etat !== vue) {
    setVue(etat)
    setCorrige([])
  }
  const enCause = (n: string) => (n === 'budget_usd' && depasse) || (etat.champ === n && etat.erreur && !corrige.includes(n) ? true : false)
  const sous = (n: string) =>
    n === 'budget_usd' && depasse ? (
      <p className="erreur-champ">Il reste {usd(Math.max(budget.reste, 0))} à répartir sur ce budget : la campagne ne peut pas dépasser.</p>
    ) : etat.champ === n && etat.erreur && !corrige.includes(n) ? (
      <p className="erreur-champ">{etat.erreur}</p>
    ) : null
  const toucher = (n: string) => setCorrige((l) => (l.includes(n) ? l : [...l, n]))
  const prevu = cout && o ? objectifCalcule(budgetUsd, cout, o.cpm) : null
  const nom = lancee && campagne ? campagne.nom : nomCampagne(budget.nom, budget.date, plateforme, objectif, campagne?.ordre ?? ordre)

  return (
    <>
      <div>
        <h1>{campagne ? 'Modifier la campagne' : 'Ajouter une campagne'}</h1>
        <p className="sous">
          {budget.nom}. Il reste {usd(Math.max(budget.reste, 0))} à répartir.
        </p>
      </div>
      {demande && (
        <div className="bloc" style={{ padding: 16 }}>
          <p className="fort">La demande du client</p>
          <p className="sous" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', marginTop: 6 }}>
            {demande.texte}
          </p>
        </div>
      )}
      <form action={action}>
        {apres && <input type="hidden" name="apres" value={apres} />}
        {demande && <input type="hidden" name="demande_id" value={demande.id} />}
        {campagne ? <input type="hidden" name="id" value={campagne.id} /> : <input type="hidden" name="budget_id" value={budget.id} />}
        <div className="rangee">
          <div className="champ">
            <label htmlFor="plateforme">Plateforme</label>
            <select id="plateforme" name="plateforme" className="choix" value={plateforme} onChange={(e) => setPlateforme(e.target.value)} disabled={lancee}>
              {PLATEFORMES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        <ChoixObjectif objectif={objectif} lieu={campagne?.lieu ?? voulu['Lieu de conversion'] ?? ''} disabled={lancee} onChange={(x) => {
          setObjectif(x)
          setPrixSaisi(null)
        }} />
        {plateforme === 'Meta' ? (
          // Meta : les lieux se règlent sur chaque ad set ; la zone demandée par le client sert de départ au premier.
          <input type="hidden" name="zone" value={campagne?.zone ?? voulu['Zone'] ?? ''} />
        ) : (
          <ChoixZones defaultValue={etat.valeurs?.zone ?? campagne?.zone ?? voulu['Zone'] ?? ''} onChange={setZone} />
        )}
        <div className="rangee">
          <div className="champ">
            <label htmlFor="compte_id">Compte pub</label>
            <select id="compte_id" name="compte_id" className="choix" value={compte?.id ?? ''} onChange={(e) => {
              setCompteId(e.target.value)
              toucher('compte_id')
            }} required disabled={lancee} aria-invalid={enCause('compte_id') || undefined}>
              <option value="">{proposes.length ? 'Choisir un compte' : `Aucun compte ${plateforme}`}</option>
              {proposes.map((c) => {
                const regle = coutRegle(c.id)
                return (
                  <option key={c.id} value={c.id}>
                    {c.nom}, {(c.devise_meta ?? c.devise).toLowerCase()}
                    {regle ? ` : ${nomCout(regle, o)}` : ' : coût à régler'}
                  </option>
                )
              })}
            </select>
            {sous('compte_id')}
          </div>
        </div>
        {proposes.length === 0 && (
          <Message genre="erreur">
            Tu n’as pas de compte {plateforme}. Ajoute-le dans Mes informations, « Comptes pub et coûts », avec son coût de la période.
          </Message>
        )}
        <Segment
          nom="mode"
          label="Mode de budget"
          options={[
            ['cbo', 'CBO : budget sur la campagne'],
            ['abo', 'ABO : budget par ad set'],
          ]}
          valeur={mode}
          surChoix={setMode}
        />
        {mode === 'cbo' ? (
          <>
          <div className="rangee">
            <Champ id="budget_usd" montant label="Budget pub" taille="moyen" droite unite="$" inputMode="decimal" maxLength={12} value={montant} onChange={(e) => {
              setMontant(e.target.value)
              toucher('budget_usd')
            }} required aria-invalid={enCause('budget_usd') || undefined} />
          </div>
          {sous('budget_usd')}
          </>
        ) : (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>En ABO, le budget se saisit sur chaque ad set : la campagne fait le total.</span>
          </p>
        )}
        <div className="rangee">
          <Champ id="debut" label="Date de début" type="date" defaultValue={etat.valeurs?.debut ?? campagne?.debut ?? jourDemande(voulu['Début souhaité'])} disabled={lancee} />
          <Champ id="fin" label="Date de fin" type="date" defaultValue={etat.valeurs?.fin ?? campagne?.fin ?? ''} disabled={lancee} aria-invalid={enCause('fin') || undefined} onChange={() => toucher('fin')} />
        </div>
        {sous('fin')}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>
            {terminee
              ? 'Cette campagne est terminée : elle ne se modifie plus.'
              : lancee
              ? 'La campagne est lancée : sa plateforme, son objectif, ses dates et son compte ne changent plus. Pour les changer, c’est « Arrêter et relancer ».'
              : 'La date de fin est une date prévue : la campagne ne s’arrête pas toute seule, c’est toi qui l’arrêtes.'}
          </span>
        </p>

        <div className="trait" />
        <div className="rangee">
          <Champ
            id="prix"
            label={o?.cpm ? 'Prix client (CPM)' : `Prix client${o?.par ? ` par ${o.par}` : ''}`}
            taille="moyen"
            droite
            unite="DA"
            inputMode="decimal"
            maxLength={14}
            placeholder="À saisir"
            value={prixSaisi ?? (propose ? ecrirePrix(propose) : '')}
            onChange={(e) => {
              setPrixSaisi(e.target.value)
              toucher('prix')
            }}
            disabled={lancee}
            aria-invalid={enCause('prix') || undefined}
          />
        </div>
        {sous('prix')}
        <p className="petit">{!lancee && prixSaisi !== null ? 'Prix saisi pour cette campagne.' : origine}</p>
        {repere && (
          <p className="petit">
            Repère maison : {direCout(repere.bon).replace(' $', '')} à {direCout(repere.cher)} sur {repere.n} campagnes, {repere.pays}.
          </p>
        )}
        <div className="encart">
          <span className="fort">Objectif calculé</span>
          <span className="montant">{prevu !== null && budgetUsd > 0 ? `${nombre(prevu)} ${o?.resultats ?? ''}` : '—'}</span>
        </div>
        <p className="petit" style={{ overflowWrap: 'anywhere' }}>
          Nom de la campagne, composé tout seul : {nom}
        </p>

        {etat.erreur && !etat.champ && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={apres ?? budget.retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || terminee || depasse}>
            <Icone nom="coche" />
            {campagne ? 'Enregistrer la campagne' : 'Ajouter la campagne'}
          </button>
        </div>
      </form>
      {campagne && !lancee && (
        <form action={supprimerCampagne}>
          <input type="hidden" name="id" value={campagne.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cette campagne
          </button>
        </form>
      )}
    </>
  )
}

export function FormCampagne(props: Props) {
  if (props.campagne) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
