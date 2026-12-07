'use client'

import Link from 'next/link'
import { useActionState, useRef, useState, type ReactNode } from 'react'
import { enregistrerPlanAgence } from '@/app/(espace)/espace/actions'
import { lienFinal, limiteDe, nomAd, nomAdSet, utmAd, type Limites } from '@/lib/ads'
import { dateFr } from '@/lib/calculs'
import { da, lireMontant } from '@/lib/format'
import { lireAudience, lirePlacements } from '@/lib/meta'
import { budgetCampagne, nomPlan, nouvelAd, nouvelAdSet, nouvelleCampagne, sansUtm, typeDeLien, zoneDesAdsets, type AdPlan, type AdSetPlan, type CampagnePlan, type EtatPlan, type NiveauPlan } from '@/lib/plan-agence'
import type { AudienceDuClient, CiblageDuClient } from '@/lib/donnees-audiences'
import { ApercuCreatif } from './ApercuCreatif'
import { ChoixObjectif } from './ChoixObjectif'
import { ChoixZones } from './ChoixZones'
import { Pastille } from './pastilles'
import { ReglagesMeta } from './ReglagesMeta'
import { Champ, ChampLu, Entete, Icone, Message, Segment, Tuiles, classeBouton } from './ui'

// L'espace d'une agence partenaire : elle crée le plan média d'un de ses clients sur un bon de commande ouvert, puis l'envoie.
// « Les campagnes » : chaque campagne porte son lien de destination et son créatif (écran 19).
// « Tout » : elle crée aussi les ad sets et les ads, et choisit CBO ou ABO (écran 19 bis).
// Les noms et les UTM se font tout seuls. Elle ne voit ni les comptes pub, ni les coûts, ni les dollars.

type AdE = AdPlan & { cle: number }
type AdSetE = Omit<AdSetPlan, 'ads'> & { cle: number; saisie: string; ads: AdE[] }
type CampagneE = Omit<CampagnePlan, 'adsets'> & { cle: number; saisie: string; adsets: AdSetE[] }

// « 500 000.00 », comme les autres champs de montant.
const ecrireMontant = (n: number) => (n > 0 ? `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.00` : '')

// Les clés de départ sont toujours les mêmes (1, 2, 3…) : le serveur et le navigateur affichent la même chose.
function versEdition(liste: CampagnePlan[]): CampagneE[] {
  let k = 0
  return liste.map((c) => ({
    ...c,
    cle: ++k,
    saisie: c.mode === 'cbo' ? ecrireMontant(c.budget) : '',
    adsets: c.adsets.map((a) => ({ ...a, cle: ++k, saisie: ecrireMontant(a.budget), ads: a.ads.map((x) => ({ ...x, cle: ++k })) })),
  }))
}
const versPlan = (c: CampagneE): CampagnePlan => ({
  plateforme: c.plateforme,
  objectif: c.objectif,
  lieu: c.lieu,
  zone: c.zone,
  budget: budgetCampagne(c),
  debut: c.debut,
  fin: c.fin,
  mode: c.mode,
  lien_url: c.lien_url,
  drive_url: c.drive_url,
  adsets: c.adsets.map((a) => ({ ciblage: a.ciblage, budget: a.budget, audience: a.audience, placements: a.placements, ads: a.ads.map((x) => ({ lien_url: x.lien_url, drive_url: x.drive_url, texte: x.texte, titre: x.titre })) })),
})
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

function BoutonCopier({ texte }: { texte: string }) {
  const [fait, setFait] = useState(false)
  return (
    <button
      type="button"
      className={classeBouton()}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texte)
          setFait(true)
          setTimeout(() => setFait(false), 2000)
        } catch {
          setFait(false)
        }
      }}
    >
      <Icone nom={fait ? 'coche' : 'copier'} />
      {fait ? 'Lien copié' : 'Copier le lien final'}
    </button>
  )
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="remarque">
    <Icone nom="info" taille={16} />
    <span>{children}</span>
  </p>
)

export type PropsEditeur = {
  client: { id: string; nom: string }
  bc: { id: string; nom: string; budget: number; accepte_le: string | null }
  niveau: NiveauPlan
  plateformes: string[]
  limites: Limites
  // Le jour qui entre dans le nom des campagnes : celui de la création du plan.
  jour: string
  etat: EtatPlan | null
  envoyeLe: string | null
  refus: { motif: string; detail: string; le: string | null } | null
  depart: CampagnePlan[]
  // Le plan repris, s'il y en a un (« Client, BC 2026-003 »).
  copie: string | null
  // Le nom de mon agence, tel que l'agence le lit.
  agence: string
  // Les audiences et les ciblages enregistrés que j'ai rattachés à ce client.
  audiences: AudienceDuClient[]
  ciblages: CiblageDuClient[]
}

export function EditeurPlanAgence(p: PropsEditeur) {
  const [etat, action, enCours] = useActionState(enregistrerPlanAgence, {})
  const [campagnes, setCampagnes] = useState<CampagneE[]>(() =>
    versEdition(p.depart.length || p.etat ? p.depart : [nouvelleCampagne(p.plateformes.length === 1 ? p.plateformes[0] : '')]),
  )
  const suivante = useRef(100000)
  const nouvelleCle = () => ++suivante.current
  const verrouille = p.etat === 'envoye'
  const tout = p.niveau === 'tout'
  const reparti = campagnes.reduce((s, c) => s + budgetCampagne(c), 0)
  const reste = p.bc.budget - reparti
  const [, maxAdsMeta] = limiteDe(p.limites, 'Meta')

  const majC = (cc: number, f: (c: CampagneE) => CampagneE) => setCampagnes((l) => l.map((c) => (c.cle === cc ? f(c) : c)))
  const majA = (cc: number, ca: number, f: (a: AdSetE) => AdSetE) => majC(cc, (c) => ({ ...c, adsets: c.adsets.map((a) => (a.cle === ca ? f(a) : a)) }))
  const majX = (cc: number, ca: number, cx: number, f: (x: AdE) => AdE) => majA(cc, ca, (a) => ({ ...a, ads: a.ads.map((x) => (x.cle === cx ? f(x) : x)) }))
  const copier = (c: CampagneE): CampagneE => ({ ...c, cle: nouvelleCle(), adsets: c.adsets.map((a) => ({ ...a, cle: nouvelleCle(), ads: a.ads.map((x) => ({ ...x, cle: nouvelleCle() })) })) })
  const adSetVide = (): AdSetE => ({ ...nouvelAdSet(), cle: nouvelleCle(), saisie: '', ads: [{ ...nouvelAd(), cle: nouvelleCle() }] })

  const titre = !p.etat || p.etat === 'brouillon' ? 'Nouveau plan média' : 'Plan média'
  const etiquette =
    p.etat === 'envoye' ? (
      <Pastille genre="attention" icone="horloge">
        En attente de validation
      </Pastille>
    ) : p.etat === 'refuse' ? (
      <Pastille genre="alerte" icone="alerte">
        Refusé
      </Pastille>
    ) : (
      <Pastille genre="discret" icone="crayon">
        Brouillon
      </Pastille>
    )

  return (
    <>
      <Entete
        retour={{ href: `/espace/clients/${p.client.id}/plan`, label: 'Plan média' }}
        titre={titre}
        etiquette={etiquette}
        sous={`${p.client.nom}, sur le bon de commande ${p.bc.nom}.`}
        actions={
          verrouille ? undefined : (
            <>
              <Link href={`/espace/clients/${p.client.id}/plan/${p.bc.id}/reprendre`} className={classeBouton()}>
                <Icone nom="copier" />
                Reprendre un plan existant
              </Link>
              <button type="submit" form="plan-agence" name="envoyer" value="0" formNoValidate className={classeBouton()} disabled={enCours}>
                Enregistrer le brouillon
              </button>
              <button type="submit" form="plan-agence" name="envoyer" value="1" className={classeBouton('principal')} disabled={enCours || p.plateformes.length === 0}>
                <Icone nom="envoi" />
                Envoyer pour validation
              </button>
            </>
          )
        }
      />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}
      {p.etat === 'refuse' && p.refus && (
        <Message genre="erreur">
          {p.agence} a refusé ce plan{p.refus.le ? ` le ${dateFr(p.refus.le)}` : ''}. Motif : {p.refus.motif}
          {p.refus.detail ? `. ${p.refus.detail}` : ''}. Corrigez le plan, puis renvoyez-le.
        </Message>
      )}
      {verrouille && (
        <Note>
          Envoyé{p.envoyeLe ? ` le ${dateFr(p.envoyeLe)}` : ''}. {p.agence} le vérifie : rien ne se lance avant son acceptation.
        </Note>
      )}
      {p.copie && <Note>Repris du plan de {p.copie}, sans les dates. Enregistrez le brouillon pour le garder.</Note>}
      {p.plateformes.length === 0 && <Message genre="erreur">Aucune plateforme n’est encore demandée pour ce client. Votre agence la choisit : écrivez-lui.</Message>}

      <Tuiles
        chiffres={[
          { label: 'Budget du bon de commande', valeur: da(p.bc.budget), note: p.bc.accepte_le ? `${p.bc.nom}, accepté le ${dateFr(p.bc.accepte_le)}` : p.bc.nom },
          { label: 'Réparti', valeur: da(reparti), note: `Sur ${pluriel(campagnes.length, 'campagne')}` },
          { label: 'Reste à répartir', valeur: da(reste), note: 'Le total ne dépasse jamais le budget', ton: reste < 0 ? 'alerte' : undefined },
        ]}
      />

      <form id="plan-agence" action={action} className="pile" style={{ gap: 'inherit' }}>
        <input type="hidden" name="client_id" value={p.client.id} />
        <input type="hidden" name="budget_id" value={p.bc.id} />
        <input type="hidden" name="campagnes" value={JSON.stringify(campagnes.map(versPlan))} />
        {campagnes.map((c, i) => {
          const nom = nomPlan(p.bc.nom, p.jour, c, i + 1)
          const abo = c.mode === 'abo'
          const meta = c.plateforme === 'Meta'
          const [maxAdsets, maxAds] = limiteDe(p.limites, c.plateforme)
          const pc = `c${c.cle}-`
          const zoneMeta = tout && meta
          return (
            <section key={c.cle} className="pile">
              <div className="ligne entre">
                <h2>Campagne {i + 1}</h2>
                {!verrouille && (
                  <div className="ligne">
                    <button type="button" className={classeBouton()} onClick={() => setCampagnes((l) => [...l.slice(0, i + 1), copier(c), ...l.slice(i + 1)])} disabled={campagnes.length >= 50}>
                      <Icone nom="copier" />
                      Dupliquer
                    </button>
                    <button type="button" className={classeBouton()} onClick={() => setCampagnes((l) => l.filter((x) => x.cle !== c.cle))}>
                      Retirer
                    </button>
                  </div>
                )}
              </div>
              <fieldset className="sans-cadre" disabled={verrouille}>
                <div className="rangee">
                  <ChampLu label="Nom de la campagne">{nom || <span className="sous">Il se compose quand la plateforme et l’objectif sont choisis.</span>}</ChampLu>
                </div>
                <div className="rangee">
                  <div className="champ">
                    <label htmlFor={`${pc}plateforme`}>Plateforme</label>
                    <select id={`${pc}plateforme`} className="choix" value={c.plateforme} required onChange={(e) => majC(c.cle, (x) => ({ ...x, plateforme: e.target.value }))}>
                      <option value="">Choisir</option>
                      {p.plateformes.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </div>
                  {abo ? (
                    <ChampLu label="Budget, total des ad sets">{da(budgetCampagne(c))}</ChampLu>
                  ) : (
                    <Champ
                      id={`${pc}budget`}
                      montant
                      label="Budget"
                      droite
                      unite="DA"
                      inputMode="numeric"
                      required
                      value={c.saisie}
                      onChange={(e) => {
                        const v = e.target.value
                        majC(c.cle, (x) => ({ ...x, saisie: v, budget: lireMontant(v) }))
                      }}
                    />
                  )}
                </div>
                <ChoixObjectif prefixe={pc} objectif={c.objectif} lieu={c.lieu} disabled={verrouille} onChange={(o, l) => majC(c.cle, (x) => ({ ...x, objectif: o, lieu: l }))} />
                {zoneMeta ? (
                  <div className="rangee">
                    <ChampLu label="Zone">{zoneDesAdsets(c.adsets) || <span className="sous">Elle reprend les lieux de ses ad sets.</span>}</ChampLu>
                  </div>
                ) : (
                  <ChoixZones id={`${pc}zone`} defaultValue={c.zone} disabled={verrouille} onChange={(z) => majC(c.cle, (x) => ({ ...x, zone: z }))} />
                )}
                <div className="rangee" style={{ maxWidth: 440 }}>
                  <Champ id={`${pc}debut`} label="Date de début" type="date" value={c.debut} onChange={(e) => majC(c.cle, (x) => ({ ...x, debut: e.target.value }))} />
                  <Champ id={`${pc}fin`} label="Date de fin" type="date" value={c.fin} min={c.debut || undefined} onChange={(e) => majC(c.cle, (x) => ({ ...x, fin: e.target.value }))} />
                </div>

                {!tout && (
                  <>
                    <div className="rangee">
                      <Champ id={`${pc}destination`} label="Lien de destination" type="url" placeholder="https://" maxLength={490} value={c.lien_url} onChange={(e) => majC(c.cle, (x) => ({ ...x, lien_url: e.target.value.trim() }))} />
                    </div>
                    {typeDeLien(c.lien_url) === 'site' && nom ? (
                      <>
                        <div className="rangee">
                          <ChampLu label="UTM source">{utmAd(c.plateforme, nom, 1, 1).source}</ChampLu>
                          <ChampLu label="UTM medium">{utmAd(c.plateforme, nom, 1, 1).medium}</ChampLu>
                          <ChampLu label="UTM campaign">{utmAd(c.plateforme, nom, 1, 1).campaign}</ChampLu>
                        </div>
                        <div className="rangee" style={{ alignItems: 'flex-end' }}>
                          <ChampLu label="Lien final">
                            <span style={{ fontSize: 14, fontWeight: 400 }}>{lienFinal(c.lien_url, utmAd(c.plateforme, nom, 1, 1))}</span>
                          </ChampLu>
                          <BoutonCopier texte={lienFinal(c.lien_url, utmAd(c.plateforme, nom, 1, 1))} />
                        </div>
                      </>
                    ) : (
                      <p className="sous">{typeDeLien(c.lien_url) === 'site' ? 'Les UTM se remplissent quand la plateforme et l’objectif sont choisis.' : sansUtm(c.lien_url)}</p>
                    )}
                    <div className="rangee">
                      <Champ id={`${pc}drive`} label="Lien du créatif dans Drive" type="url" placeholder="https://drive.google.com/…" maxLength={490} value={c.drive_url} onChange={(e) => majC(c.cle, (x) => ({ ...x, drive_url: e.target.value.trim() }))} />
                    </div>
                    <ApercuCreatif url={c.drive_url} vous />
                  </>
                )}

                {tout && (
                  <>
                    <div style={{ maxWidth: 560 }}>
                      <Segment
                        nom={`${pc}mode`}
                        label="Mode de budget"
                        options={[
                          ['cbo', 'CBO : budget sur la campagne'],
                          ['abo', 'ABO : budget par ad set'],
                        ]}
                        valeur={c.mode}
                        surChoix={(v) => majC(c.cle, (x) => ({ ...x, mode: v === 'abo' ? 'abo' : 'cbo' }))}
                      />
                    </div>
                    {c.adsets.map((a, j) => {
                      const pa = `${pc}a${a.cle}-`
                      return (
                        <div key={a.cle} className="bloc-adset">
                          <div className="tete-bloc">
                            <h3>Ad set {j + 1}</h3>
                            <span className="sous">
                              {pluriel(a.ads.length, 'ad')}
                              {maxAds !== null ? ` sur ${maxAds} possibles` : ''}
                            </span>
                          </div>
                          <div className="rangee">
                            <ChampLu label="Nom de l’ad set">{nom ? nomAdSet(nom, j + 1) : '—'}</ChampLu>
                          </div>
                          {meta ? (
                            <ReglagesMeta
                              prefixe={pa}
                              lieu={c.lieu}
                              objectif={c.objectif}
                              audiencesDispo={p.audiences}
                              ciblages={p.ciblages}
                              audience={lireAudience(a.audience)}
                              placements={lirePlacements(a.placements)}
                              onChange={(au, pl) => majA(c.cle, a.cle, (x) => ({ ...x, audience: au, placements: pl }))}
                            />
                          ) : (
                            <div className="rangee">
                              <Champ id={`${pa}ciblage`} label="Ciblage" maxLength={200} placeholder="Familles, 28 à 45 ans" required value={a.ciblage} onChange={(e) => majA(c.cle, a.cle, (x) => ({ ...x, ciblage: e.target.value }))} />
                            </div>
                          )}
                          {abo && (
                            <div className="rangee">
                              <Champ
                                id={`${pa}budget`}
                                montant
                                label="Budget de l’ad set"
                                taille="moyen"
                                droite
                                unite="DA"
                                inputMode="numeric"
                                required
                                value={a.saisie}
                                onChange={(e) => {
                                  const v = e.target.value
                                  majA(c.cle, a.cle, (x) => ({ ...x, saisie: v, budget: lireMontant(v) }))
                                }}
                              />
                            </div>
                          )}
                          {a.ads.map((x, k) => {
                            const px = `${pa}x${x.cle}-`
                            const site = typeDeLien(x.lien_url) === 'site'
                            const final = site && nom ? lienFinal(x.lien_url, utmAd(c.plateforme, nom, j + 1, k + 1)) : ''
                            return (
                              <div key={x.cle} className="bloc-ad">
                                <div className="tete-bloc">
                                  <h3>Ad {k + 1}</h3>
                                  <span className="sous">{nom ? nomAd(nom, j + 1, k + 1) : ''}</span>
                                </div>
                                <div className="rangee">
                                  <Champ id={`${px}destination`} label="Lien de destination" type="url" placeholder="https://" maxLength={490} value={x.lien_url} onChange={(e) => majX(c.cle, a.cle, x.cle, (y) => ({ ...y, lien_url: e.target.value.trim() }))} />
                                  <Champ id={`${px}drive`} label="Lien du créatif dans Drive" type="url" placeholder="https://drive.google.com/…" maxLength={490} value={x.drive_url} onChange={(e) => majX(c.cle, a.cle, x.cle, (y) => ({ ...y, drive_url: e.target.value.trim() }))} />
                                </div>
                                <ApercuCreatif url={x.drive_url} vous />
                                <div className="champ">
                                  <label htmlFor={`${px}texte`}>Texte de la pub</label>
                                  <textarea id={`${px}texte`} className="saisie" rows={4} maxLength={2000} placeholder="Le texte au-dessus du visuel" value={x.texte} onChange={(e) => majX(c.cle, a.cle, x.cle, (y) => ({ ...y, texte: e.target.value }))} />
                                </div>
                                <div className="rangee">
                                  <Champ id={`${px}titre`} label="Titre" maxLength={255} placeholder="Le titre sous le visuel" value={x.titre} onChange={(e) => majX(c.cle, a.cle, x.cle, (y) => ({ ...y, titre: e.target.value }))} />
                                </div>
                                {final ? (
                                  <div className="rangee" style={{ alignItems: 'flex-end' }}>
                                    <ChampLu label="Lien final, avec ses UTM">
                                      <span style={{ fontSize: 14, fontWeight: 400 }}>{final}</span>
                                    </ChampLu>
                                    <BoutonCopier texte={final} />
                                  </div>
                                ) : (
                                  <p className="sous">{site ? 'Les UTM se remplissent quand la plateforme et l’objectif sont choisis.' : sansUtm(x.lien_url)}</p>
                                )}
                                {!verrouille && a.ads.length > 1 && (
                                  <button type="button" className="lien-action" onClick={() => majA(c.cle, a.cle, (y) => ({ ...y, ads: y.ads.filter((z) => z.cle !== x.cle) }))}>
                                    <Icone nom="croix" taille={16} />
                                    Retirer cet ad
                                  </button>
                                )}
                              </div>
                            )
                          })}
                          {!verrouille && (
                            <div className="ligne entre">
                              <button
                                type="button"
                                className={classeBouton()}
                                disabled={maxAds !== null && a.ads.length >= maxAds}
                                onClick={() => majA(c.cle, a.cle, (y) => ({ ...y, ads: [...y.ads, { ...nouvelAd(), cle: nouvelleCle() }] }))}
                              >
                                <Icone nom="plus" />
                                Ajouter un ad
                              </button>
                              <button type="button" className="lien-action" onClick={() => majC(c.cle, (y) => ({ ...y, adsets: y.adsets.filter((z) => z.cle !== a.cle) }))}>
                                <Icone nom="croix" taille={16} />
                                Retirer cet ad set
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {!verrouille && (
                      <div>
                        <button type="button" className={classeBouton()} disabled={maxAdsets !== null && c.adsets.length >= maxAdsets} onClick={() => majC(c.cle, (y) => ({ ...y, adsets: [...y.adsets, adSetVide()] }))}>
                          <Icone nom="plus" />
                          Ajouter un ad set
                        </button>
                      </div>
                    )}
                  </>
                )}
              </fieldset>
            </section>
          )
        })}
      </form>

      {!verrouille && (
        <div>
          <button type="button" className={classeBouton()} disabled={campagnes.length >= 50} onClick={() => setCampagnes((l) => [...l, { ...nouvelleCampagne(p.plateformes.length === 1 ? p.plateformes[0] : ''), cle: nouvelleCle(), saisie: '', adsets: [] }])}>
            <Icone nom="plus" />
            Ajouter une campagne
          </button>
        </div>
      )}

      {tout ? (
        <>
          <Note>Vous créez les ad sets et les ads de chaque campagne. Leurs noms se composent tout seuls, à partir du nom de la campagne.</Note>
          <Note>Mode de budget. CBO : le budget est sur la campagne. ABO : il est sur chaque ad set, et la campagne fait le total.</Note>
          <Note>Le lien de destination, les UTM, le créatif, le texte et le titre de la pub sont sur chaque ad. Les UTM se remplissent tout seuls.</Note>
          <Note>
            Rubis compte vos ad sets et vos ads, et bloque au-dessus de la limite de la plateforme.
            {p.plateformes.includes('Meta') && maxAdsMeta !== null ? ` Pour Meta : ${maxAdsMeta} ads par ad set.` : ''}
          </Note>
          <Note>La date de fin est une date prévue : une campagne ne s’arrête pas toute seule. Une fois la campagne lancée, ses dates ne changent plus.</Note>
          <Note>L’objectif calculé s’affiche une fois le plan accepté. Rien ne se lance avant l’acceptation du plan.</Note>
        </>
      ) : (
        <>
          <Note>Le nom de la campagne se compose tout seul : numéro du bon de commande, date, plateforme, objectif et numéro d’ordre. Les UTM se remplissent à partir de ce nom.</Note>
          <Note>La date de fin est une date prévue : une campagne ne s’arrête pas toute seule. Une fois la campagne lancée, ses dates ne changent plus.</Note>
          <Note>Le créatif passe par trois statuts : à fournir, reçu, validé. Une campagne ne se lance pas sans créatif validé.</Note>
          <Note>L’objectif calculé de chaque campagne s’affiche une fois le plan accepté.</Note>
          <Note>Rien ne se lance avant l’acceptation du plan. Ensuite, toute modification passe par une demande.</Note>
        </>
      )}
    </>
  )
}
