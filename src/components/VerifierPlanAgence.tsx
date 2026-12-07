'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { accepterPlanAgence, refuserPlanAgence } from '@/app/(app)/ads/actions'
import { clientEtBudget, lienFinal, nomAd, nomAdSet, nomCout, trouverObjectif, utmAd } from '@/lib/ads'
import { dateFr } from '@/lib/calculs'
import { da, lireMontant, nombre, taux as ecrireTaux, usd } from '@/lib/format'
import { lireAudience, lirePlacements } from '@/lib/meta'
import type { Controle } from '@/lib/controle-liens'
import { MOTIFS_REFUS, budgetCampagne, calculCampagne, lienSur, nomPlan, sansUtm, typeDeLien, zoneDesAdsets, type CampagnePlan, type NiveauPlan } from '@/lib/plan-agence'
import type { AudienceDuClient, CiblageDuClient } from '@/lib/donnees-audiences'
import { ApercuCreatif } from './ApercuCreatif'
import { ChoixObjectif } from './ChoixObjectif'
import { ChoixZones } from './ChoixZones'
import { Copier } from './Copier'
import { Pastille } from './pastilles'
import { ReglagesMeta } from './ReglagesMeta'
import { ChampLu, Champ, Entete, Icone, Message, Segment, Tuiles, classeBouton } from './ui'

// Je vérifie le plan média envoyé par une agence partenaire (écrans 22 et 22 bis) : l'objectif de chaque campagne d'abord,
// puis ses liens et son créatif, avec le contrôle fait avant d'accepter. J'ajoute le compte pub et le coût prévu :
// le budget pub en dollars et l'objectif calculé se font tout seuls. Je corrige ce qu'il faut avant d'accepter : la campagne
// (objectif, zone, dates, budget, mode), l'ad set (ciblage, budget en ABO), l'ad (texte, titre). Le nom suit, la plateforme
// et les liens restent ceux de l'agence. J'accepte, ou je refuse avec un motif.

export type ControleAd = { lien: Controle; drive: Controle }
export type PropsVerifier = {
  planId: string
  agence: string
  client: string
  bc: { nom: string; budget: number; dollars: number; commission: number; part: number; taux: number }
  envoyeLe: string | null
  niveau: NiveauPlan
  campagnes: CampagnePlan[]
  // Pour composer le nom de chaque campagne : le bon de commande et le jour de création du plan.
  bcNom: string
  jour: string
  comptes: { id: string; nom: string; devise: string; plateforme: string }[]
  couts: { compte_id: string; objectif: string; cout: number }[]
  historique: Record<string, { cout: number; reel: boolean; campagne: string }>
  // Par campagne : accès reçu, tracking, et pour « Les campagnes » son lien et son créatif ; pour « Tout », ad par ad.
  controles: { acces: boolean; tracking: boolean; lien: Controle; drive: Controle; ads: ControleAd[][] }[]
  maxAds: (number | null)[]
  // Les audiences et les ciblages enregistrés du client, et son identifiant pour « Enregistrer ce ciblage ».
  clientId: string
  audiences: AudienceDuClient[]
  ciblages: CiblageDuClient[]
  // Le plan ne passe pas le contrôle de Rubis : il ne peut que se refuser.
  bloque: string | null
}

// Le plan en cours de correction : chaque budget garde aussi ce qui est écrit dans son champ.
type AdSetV = CampagnePlan['adsets'][number] & { saisie: string }
type CampagneV = Omit<CampagnePlan, 'adsets'> & { saisie: string; adsets: AdSetV[] }
const ecrireMontant = (n: number) => (n > 0 ? `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.00` : '')
const versPlan = (c: CampagneV): CampagnePlan => ({
  ...c,
  budget: budgetCampagne(c),
  adsets: c.adsets.map((a) => ({ ciblage: a.ciblage, budget: a.budget, audience: a.audience, placements: a.placements, ads: a.ads })),
})
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const court = (url: string) => url.replace(/^https?:\/\//, '')

function Lien({ url }: { url: string }) {
  const sur = lienSur(url)
  return sur ? (
    <a href={sur} target="_blank" rel="noopener noreferrer" className="lien" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
      {court(sur)}
    </a>
  ) : (
    <span className="sous">{url ? 'Lien illisible' : 'Pas de lien'}</span>
  )
}

function Utm({ plateforme, nom, url, adset, ad }: { plateforme: string; nom: string; url: string; adset: number; ad: number }) {
  if (typeDeLien(url) !== 'site' || !lienSur(url)) return <span className="sous">{sansUtm(url)}</span>
  const u = utmAd(plateforme, nom, adset, ad)
  return (
    <div className="deux-lignes" style={{ alignItems: 'flex-start' }}>
      <span className="fort">
        {u.source}, {u.medium}
      </span>
      <span className="petit" style={{ overflowWrap: 'anywhere' }}>
        {u.campaign}
      </span>
      <span className="petit">{u.content}</span>
      <Copier texte={lienFinal(url, u)} label="Copier le lien final" />
    </div>
  )
}

function BoutonValider({ url, valide, nomCase, surValide }: { url: string; valide: boolean; nomCase: string; surValide: (v: boolean) => void }) {
  if (!lienSur(url)) return null
  return (
    <label className={classeBouton()} style={{ cursor: 'pointer', position: 'relative' }}>
      <input type="checkbox" name={nomCase} form="accepter" checked={valide} onChange={(e) => surValide(e.target.checked)} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      <Icone nom={valide ? 'croix' : 'coche'} />
      {valide ? 'Annuler la validation' : 'Valider le créatif'}
    </label>
  )
}

function Creatif({ url, valide }: { url: string; valide: boolean }) {
  const sur = lienSur(url)
  return (
    <div className="deux-lignes" style={{ alignItems: 'flex-start', gap: 6 }}>
      {sur ? (
        <a href={sur} target="_blank" rel="noopener noreferrer" className="lien fort">
          Ouvrir dans Drive
        </a>
      ) : (
        <span className="sous">Pas encore de dossier</span>
      )}
      {sur ? (
        valide ? (
          <Pastille genre="ok" icone="coche">
            Validé
          </Pastille>
        ) : (
          <Pastille genre="attention" icone="horloge">
            Reçu
          </Pastille>
        )
      ) : (
        <Pastille genre="discret" icone="crayon">
          À fournir
        </Pastille>
      )}
    </div>
  )
}

const pastille = (c: Controle, ok: string, ko: string) =>
  c === 'ok' ? (
    <Pastille genre="ok" icone="coche">
      {ok}
    </Pastille>
  ) : (
    <Pastille genre="alerte" icone="alerte">
      {ko}
    </Pastille>
  )
const utmPastille = (url: string) =>
  typeDeLien(url) === 'site' ? (
    <Pastille genre="ok" icone="coche">
      Les UTM sont là
    </Pastille>
  ) : (
    <Pastille genre="discret" icone="croix">
      UTM : sans objet
    </Pastille>
  )

function Controles({ children, droite }: { children: ReactNode; droite?: ReactNode }) {
  return (
    <div className="controles-auto">
      <span>Contrôle avant d’accepter</span>
      <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
        {children}
        {droite && <span style={{ marginLeft: 'auto' }}>{droite}</span>}
      </div>
    </div>
  )
}

export function VerifierPlanAgence(p: PropsVerifier) {
  const [etatA, accepter, enCoursA] = useActionState(accepterPlanAgence, {})
  const [etatR, refuser, enCoursR] = useActionState(refuserPlanAgence, {})
  const tout = p.niveau === 'tout'
  // Le compte et le coût choisis pour chaque campagne ; null : rien n'est encore choisi ou saisi.
  const [comptes, setComptes] = useState<string[]>(() => p.campagnes.map((c) => {
    const siens = p.comptes.filter((x) => x.plateforme === c.plateforme)
    return siens.length === 1 ? siens[0].id : ''
  }))
  const [saisis, setSaisis] = useState<(string | null)[]>(() => p.campagnes.map(() => null))
  const [valides, setValides] = useState<Record<string, boolean>>({})
  const [plan, setPlan] = useState<CampagneV[]>(() =>
    p.campagnes.map((c) => ({ ...c, saisie: ecrireMontant(c.budget), adsets: c.adsets.map((a) => ({ ...a, saisie: ecrireMontant(a.budget) })) })),
  )
  const majC = (i: number, f: (c: CampagneV) => CampagneV) => setPlan((l) => l.map((c, n) => (n === i ? f(c) : c)))
  const majA = (i: number, j: number, f: (a: AdSetV) => AdSetV) => majC(i, (c) => ({ ...c, adsets: c.adsets.map((a, n) => (n === j ? f(a) : a)) }))
  const majX = (i: number, j: number, k: number, f: (x: AdSetV['ads'][number]) => AdSetV['ads'][number]) =>
    majA(i, j, (a) => ({ ...a, ads: a.ads.map((x, n) => (n === k ? f(x) : x)) }))
  const reparti = plan.reduce((s, c) => s + budgetCampagne(c), 0)

  // Les points à corriger, dans l'ordre du plan.
  const fautes: string[] = []
  p.campagnes.forEach((c, i) => {
    const k = p.controles[i]
    if (!k) return
    if (!tout) {
      if (k.lien === 'ko') fautes.push(`Campagne ${i + 1} : son lien de destination ne répond pas.`)
      if (k.drive === 'ko') fautes.push(`Campagne ${i + 1} : son dossier Drive ne s’ouvre pas.`)
    } else
      k.ads.forEach((as, j) =>
        as.forEach((x, n) => {
          if (x.lien === 'ko') fautes.push(`Campagne ${i + 1}, ad set ${j + 1}, ad ${n + 1} : son lien de destination ne répond pas.`)
          if (x.drive === 'ko') fautes.push(`Campagne ${i + 1}, ad set ${j + 1}, ad ${n + 1} : son dossier Drive ne s’ouvre pas.`)
        }),
      )
    if (!k.acces) fautes.push(`Campagne ${i + 1} : l’accès ${c.plateforme} n’est pas encore reçu.`)
    if (!k.tracking) fautes.push(`Campagne ${i + 1} : le tracking n’est pas encore testé.`)
  })
  const fautesUniques = [...new Set(fautes)]

  return (
    <>
      <Entete
        retour={{ href: '/a-valider', label: 'À valider' }}
        titre="Plan média à vérifier"
        etiquette={
          <Pastille genre="attention" icone="horloge">
            En attente de ta réponse
          </Pastille>
        }
        sous={`${p.agence}, pour ${p.client}. Bon de commande ${p.bc.nom}.${p.envoyeLe ? ` Envoyé le ${dateFr(p.envoyeLe)}.` : ''}`}
        actions={
          <>
            <a href="#refus" className={classeBouton()}>
              Refuser
            </a>
            <button type="submit" form="accepter" className={classeBouton('principal')} disabled={enCoursA || Boolean(p.bloque)}>
              <Icone nom="coche" />
              Accepter le plan
            </button>
          </>
        }
      />
      {p.bloque && <Message genre="erreur">Ce plan ne passe pas le contrôle de Rubis : {p.bloque} Refuse-le avec un motif.</Message>}
      {etatA.erreur && <Message genre="erreur">{etatA.erreur}</Message>}
      <Tuiles
        chiffres={[
          { label: 'Budget du bon de commande', valeur: da(p.bc.budget), note: p.bc.nom },
          { label: 'Total des campagnes', valeur: da(reparti), note: `${pluriel(p.campagnes.length, 'campagne')}, reste ${da(p.bc.budget - reparti)}` },
          { label: 'Vrai budget pub', valeur: usd(p.bc.dollars), note: `Commission ${ecrireTaux(p.bc.commission)} %, part en pub ${ecrireTaux(p.bc.part)} %, taux de ${ecrireTaux(p.bc.taux)} DA` },
        ]}
      />
      {fautesUniques.length > 0 && (
        <Message genre="erreur">
          Contrôle avant d’accepter : {pluriel(fautesUniques.length, 'point')} à corriger. {fautesUniques[0]}
        </Message>
      )}

      <form id="accepter" action={accepter} className="pile" style={{ gap: 'inherit' }}>
        <input type="hidden" name="plan_id" value={p.planId} />
        <input type="hidden" name="plan_corrige" value={JSON.stringify(plan.map(versPlan))} />
        {plan.map((c, i) => {
          const o = trouverObjectif(c.objectif)
          const nom = nomPlan(clientEtBudget(p.client, p.bcNom), p.jour, c, i + 1) || `Campagne ${i + 1}`
          const pc = `v${i}-`
          const meta = c.plateforme === 'Meta'
          const k = p.controles[i]
          const proposes = p.comptes.filter((x) => x.plateforme === c.plateforme)
          const compte = proposes.find((x) => x.id === comptes[i])
          const regleDe = (id: string) => p.couts.find((x) => x.compte_id === id && x.objectif === c.objectif)?.cout
          const connu = p.historique[c.objectif]
          const regle = compte ? regleDe(compte.id) : undefined
          const propose = connu?.cout ?? regle
          const saisi = saisis[i]
          const lu = saisi === null ? undefined : parseFloat(saisi.replace(',', '.').replace(/[^\d.]/g, ''))
          const cout = saisi === null ? propose : lu && lu > 0 ? lu : undefined
          const calcul = calculCampagne(versPlan(c), p.bc.budget, p.bc.dollars, cout ?? null, Boolean(o?.cpm))
          const origine = saisi !== null ? '' : connu ? `${connu.reel ? 'Dernier coût réel constaté' : 'Dernier coût saisi'} pour ce client, sur ${connu.campagne}.` : regle ? 'Ton coût de la période pour ce compte.' : ''
          const abo = c.mode === 'abo'
          const nbAds = c.adsets.reduce((s, a) => s + a.ads.length, 0)
          return (
            <section key={i} className="pile">
              <div className="ligne entre">
                <h2>Campagne {i + 1}</h2>
                {!tout && <BoutonValider url={c.drive_url} valide={Boolean(valides[`valide_${i}`])} nomCase={`valide_${i}`} surValide={(v) => setValides((x) => ({ ...x, [`valide_${i}`]: v }))} />}
              </div>
              <div className="rangee">
                <ChampLu label="Nom de la campagne">{nom}</ChampLu>
                <ChampLu label="Plateforme">{c.plateforme}</ChampLu>
              </div>
              <ChoixObjectif prefixe={pc} objectif={c.objectif} lieu={c.lieu} onChange={(ob, l) => majC(i, (x) => ({ ...x, objectif: ob, lieu: l }))} />
              <div className="rangee">
                {tout && meta ? (
                  <ChampLu label="Zone">{zoneDesAdsets(c.adsets) || <span className="sous">Elle reprend les lieux de ses ad sets.</span>}</ChampLu>
                ) : null}
                {abo ? (
                  <ChampLu label="Budget, total des ad sets">{da(budgetCampagne(c))}</ChampLu>
                ) : (
                  <Champ
                    id={`${pc}budget`}
                    montant
                    label="Budget de l’agence"
                    droite
                    unite="DA"
                    inputMode="numeric"
                    required
                    value={c.saisie}
                    onChange={(e) => {
                      const v = e.target.value
                      majC(i, (x) => ({ ...x, saisie: v, budget: lireMontant(v) }))
                    }}
                  />
                )}
              </div>
              {!(tout && meta) && <ChoixZones id={`${pc}zone`} defaultValue={c.zone} onChange={(z) => majC(i, (x) => ({ ...x, zone: z }))} />}
              <div className="rangee" style={{ maxWidth: 440 }}>
                <Champ id={`${pc}debut`} label="Date de début" type="date" value={c.debut} onChange={(e) => majC(i, (x) => ({ ...x, debut: e.target.value }))} />
                <Champ id={`${pc}fin`} label="Date de fin" type="date" value={c.fin} min={c.debut || undefined} onChange={(e) => majC(i, (x) => ({ ...x, fin: e.target.value }))} />
              </div>
              {tout && (
                <div style={{ maxWidth: 560 }}>
                  <Segment
                    nom={`${pc}mode`}
                    label="Mode de budget, choisi par l’agence"
                    options={[
                      ['cbo', 'CBO : budget sur la campagne'],
                      ['abo', 'ABO : budget par ad set'],
                    ]}
                    valeur={c.mode}
                    surChoix={(v) => majC(i, (x) => ({ ...x, mode: v === 'abo' ? 'abo' : 'cbo' }))}
                  />
                </div>
              )}
              {!tout && (
                <>
                  <div className="rangee">
                    <ChampLu label="Lien de destination">
                      <Lien url={c.lien_url} />
                    </ChampLu>
                    <ChampLu label="UTM">
                      <Utm plateforme={c.plateforme} nom={nom} url={c.lien_url} adset={1} ad={1} />
                    </ChampLu>
                    <ChampLu label="Créatif dans Drive">
                      <Creatif url={c.drive_url} valide={Boolean(valides[`valide_${i}`])} />
                    </ChampLu>
                  </div>
                  <ApercuCreatif url={c.drive_url} />
                  {k && (
                    <Controles>
                      {k.lien === 'aucun' ? (
                        <Pastille genre="discret" icone="croix">
                          Pas de lien
                        </Pastille>
                      ) : (
                        pastille(k.lien, 'Le lien répond', 'Le lien ne répond pas')
                      )}
                      {utmPastille(c.lien_url)}
                      {k.drive === 'aucun' ? (
                        <Pastille genre="discret" icone="crayon">
                          Créatif à fournir
                        </Pastille>
                      ) : (
                        pastille(k.drive, 'Le créatif s’ouvre', 'Le créatif ne s’ouvre pas')
                      )}
                      {pastille(k.acces ? 'ok' : 'ko', 'Accès reçu', 'Accès pas encore reçu')}
                      {pastille(k.tracking ? 'ok' : 'ko', 'Tracking OK', 'Tracking à tester')}
                    </Controles>
                  )}
                </>
              )}
              {tout && k && (
                <Controles>
                  {pastille(k.acces ? 'ok' : 'ko', 'Accès reçu', 'Accès pas encore reçu')}
                  {pastille(k.tracking ? 'ok' : 'ko', 'Tracking OK', 'Tracking à tester')}
                </Controles>
              )}
              <hr style={{ width: '100%', border: 0, borderTop: '1px solid var(--filet)', margin: 0 }} />
              <h3 style={{ margin: 0, fontSize: 15 }}>Ce que tu ajoutes</h3>
              <div className="rangee">
                <div className="champ">
                  <label htmlFor={`compte_${i}`}>Compte pub</label>
                  <select
                    id={`compte_${i}`}
                    name={`compte_${i}`}
                    className="choix"
                    required
                    value={compte?.id ?? ''}
                    onChange={(e) => {
                      const v = e.target.value
                      setComptes((l) => l.map((x, n) => (n === i ? v : x)))
                    }}
                  >
                    <option value="">{proposes.length ? 'Choisir un compte' : `Aucun compte ${c.plateforme}`}</option>
                    {proposes.map((x) => {
                      const r = regleDe(x.id)
                      return (
                        <option key={x.id} value={x.id}>
                          {x.nom}, {x.devise.toLowerCase()}
                          {r ? ` : ${nomCout(r, o)}` : ' : coût à régler'}
                        </option>
                      )
                    })}
                  </select>
                </div>
                <ChampLu label="Budget pub">{usd(calcul.usd)}</ChampLu>
                <div className="champ">
                  <label htmlFor={`cout_${i}`}>Coût prévu{o?.cpm ? ' (CPM)' : o?.par ? `, par ${o.par}` : ''}</label>
                  <div className="unite">
                    <input
                      id={`cout_${i}`}
                      name={`cout_${i}`}
                      className="droite"
                      inputMode="decimal"
                      maxLength={12}
                      required
                      value={saisi ?? (propose !== undefined ? String(propose).replace('.', ',') : '')}
                      onChange={(e) => {
                        const v = e.target.value
                        setSaisis((l) => l.map((x, n) => (n === i ? v : x)))
                      }}
                    />
                    <span>$</span>
                  </div>
                </div>
                <ChampLu label="Objectif calculé">{cout ? `${nombre(calcul.objectif)} ${o?.resultats ?? ''}` : '—'}</ChampLu>
              </div>
              {origine && <p className="sous" style={{ fontSize: 13 }}>{origine}</p>}
              {proposes.length === 0 && <Message genre="erreur">Tu n’as pas de compte {c.plateforme}. Ajoute-le dans Mes informations, « Comptes pub et coûts ».</Message>}

              {tout && (
                <>
                  <hr style={{ width: '100%', border: 0, borderTop: '1px solid var(--filet)', margin: 0 }} />
                  <h3 style={{ margin: 0, fontSize: 15 }}>
                    Ses ad sets et ses ads : {pluriel(c.adsets.length, 'ad set')}, {pluriel(nbAds, 'ad')}
                  </h3>
                  {c.adsets.map((a, j) => (
                    <div key={j} className="bloc-adset">
                      <div className="tete-bloc">
                        <h3>Ad set {j + 1}</h3>
                        <span className="sous">
                          {pluriel(a.ads.length, 'ad')}
                          {p.maxAds[i] !== null ? ` sur ${p.maxAds[i]} possibles` : ''}
                        </span>
                      </div>
                      <div className="rangee">
                        <ChampLu label="Nom de l’ad set">{nomAdSet(nom, j + 1)}</ChampLu>
                      </div>
                      {meta ? (
                        <ReglagesMeta
                          prefixe={`${pc}a${j}-`}
                          lieu={c.lieu}
                          objectif={c.objectif}
                          audiencesDispo={p.audiences}
                          ciblages={p.ciblages}
                          clientCiblage={p.clientId}
                          lienCreer={`/mes-informations/meta/audiences/nouvelle?client=${p.clientId}`}
                          audience={lireAudience(a.audience)}
                          placements={lirePlacements(a.placements)}
                          onChange={(au, pl) => majA(i, j, (x) => ({ ...x, audience: au, placements: pl }))}
                        />
                      ) : (
                        <div className="rangee">
                          <Champ id={`${pc}a${j}-ciblage`} label="Ciblage" maxLength={200} required value={a.ciblage} onChange={(e) => majA(i, j, (x) => ({ ...x, ciblage: e.target.value }))} />
                        </div>
                      )}
                      {abo && (
                        <div className="rangee">
                          <Champ
                            id={`${pc}a${j}-budget`}
                            montant
                            label="Budget de l’ad set"
                            droite
                            unite="DA"
                            inputMode="numeric"
                            required
                            value={a.saisie}
                            onChange={(e) => {
                              const v = e.target.value
                              majA(i, j, (x) => ({ ...x, saisie: v, budget: lireMontant(v) }))
                            }}
                          />
                          <ChampLu label="Budget pub">{usd(calcul.adsets[j]?.usd ?? 0)}</ChampLu>
                          <ChampLu label="Objectif calculé">{cout ? `${nombre(calcul.adsets[j]?.objectif ?? 0)} ${o?.resultats ?? ''}` : '—'}</ChampLu>
                        </div>
                      )}
                      {a.ads.map((x, n) => {
                        const kx = k?.ads[j]?.[n]
                        const cle = `valide_${i}_${j}_${n}`
                        return (
                          <div key={n} className="bloc-ad">
                            <div className="tete-bloc">
                              <h3>Ad {n + 1}</h3>
                              <span className="sous">{nomAd(nom, j + 1, n + 1)}</span>
                            </div>
                            <div className="rangee">
                              <ChampLu label="Lien de destination">
                                <Lien url={x.lien_url} />
                              </ChampLu>
                              <ChampLu label="UTM">
                                <Utm plateforme={c.plateforme} nom={nom} url={x.lien_url} adset={j + 1} ad={n + 1} />
                              </ChampLu>
                              <ChampLu label="Créatif dans Drive">
                                <Creatif url={x.drive_url} valide={Boolean(valides[cle])} />
                              </ChampLu>
                            </div>
                            <ApercuCreatif url={x.drive_url} />
                            <div className="champ">
                              <label htmlFor={`${pc}a${j}x${n}-texte`}>Texte de la pub, écrit par l’agence</label>
                              <textarea id={`${pc}a${j}x${n}-texte`} className="saisie" rows={3} maxLength={2000} value={x.texte} onChange={(e) => majX(i, j, n, (y) => ({ ...y, texte: e.target.value }))} />
                            </div>
                            <div className="rangee">
                              <Champ id={`${pc}a${j}x${n}-titre`} label="Titre" maxLength={255} value={x.titre} onChange={(e) => majX(i, j, n, (y) => ({ ...y, titre: e.target.value }))} />
                            </div>
                            {kx && (
                              <Controles droite={<BoutonValider url={x.drive_url} valide={Boolean(valides[cle])} nomCase={cle} surValide={(v) => setValides((y) => ({ ...y, [cle]: v }))} />}>
                                {kx.lien === 'aucun' ? (
                                  <Pastille genre="discret" icone="croix">
                                    Pas de lien
                                  </Pastille>
                                ) : (
                                  pastille(kx.lien, 'Le lien répond', 'Le lien ne répond pas')
                                )}
                                {utmPastille(x.lien_url)}
                                {kx.drive === 'aucun' ? (
                                  <Pastille genre="discret" icone="crayon">
                                    Créatif à fournir
                                  </Pastille>
                                ) : (
                                  pastille(kx.drive, 'Le créatif s’ouvre', 'Le créatif ne s’ouvre pas')
                                )}
                              </Controles>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </>
              )}
            </section>
          )
        })}
      </form>

      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Vérifie surtout l’objectif de chaque campagne : une vente par message n’est pas une interaction par message.</span>
      </p>
      {tout && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Cette agence crée ses ad sets et ses ads : tu vérifies aussi le mode de budget, les ciblages, et chaque ad avec son lien, ses UTM et son créatif.</span>
        </p>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Tu choisis le compte pub de chaque campagne. L’objectif calculé vient de ton coût, et l’agence le voit après ton acceptation.</span>
      </p>
      {tout && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>En ABO, le budget pub et l’objectif calculé se font ad set par ad set, et la campagne fait le total.</span>
        </p>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Une campagne ne se lance pas sans créatif validé.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>
          Tu peux corriger le plan de l’agence avant d’accepter : l’objectif, la zone, les dates, le budget{tout ? ' et le mode de budget de chaque campagne, le ciblage et le budget de chaque ad set, le texte et le titre de chaque ad' : ' de chaque campagne'}. La plateforme et les liens ne changent pas, et le total reste dans le budget du bon de commande.
        </span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Ta version est celle qui part à Meta. Chaque correction s’écrit dans l’historique du plan, vu par l’agence.</span>
      </p>
      {!tout && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>À l’acceptation, chaque campagne reçoit un premier ad set et un premier ad, avec le lien et le créatif de l’agence. Tu règles ensuite le mode, les ad sets et les ads dans ton plan.</span>
        </p>
      )}

      <section className="pile" id="refus">
        <h2>Si tu refuses</h2>
        <form action={refuser} className="pile" style={{ gap: 16 }}>
          <input type="hidden" name="plan_id" value={p.planId} />
          <div className="rangee">
            <div className="champ moyen">
              <label htmlFor="motif">Motif du refus, obligatoire</label>
              <select id="motif" name="motif" className="choix" required defaultValue="">
                <option value="" disabled>
                  Choisir
                </option>
                {MOTIFS_REFUS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            <Champ id="detail" label="Précision" maxLength={300} placeholder="Le dossier Drive de la campagne 2 n’est pas partagé." />
          </div>
          {etatR.erreur && <Message genre="erreur">{etatR.erreur}</Message>}
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>L’agence reçoit ton motif. Elle corrige son plan, puis elle le renvoie.</span>
          </p>
          <div>
            <button type="submit" className={classeBouton()} disabled={enCoursR}>
              <Icone nom="croix" />
              Refuser le plan
            </button>
          </div>
        </form>
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Rien ne se lance avant ton acceptation.</span>
      </p>
    </>
  )
}
