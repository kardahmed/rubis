import type { Metadata } from 'next'
import Link from 'next/link'
import { Ecart, Remarque, resultatsDe } from '@/components/plan'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { avancement, champsDemande } from '@/lib/ads'
import { nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { ChoixDates } from '@/components/ChoixDates'
import { paramsPeriode, periodeDe } from '@/lib/periodes'
import { listerAValider, listerDemandes, listerToutesCampagnes, type CampagneSuivie, type DemandeSuivie } from '@/lib/donnees'
import { lirePlanMeta } from '@/lib/donnees-plan-meta'
import { lireRythmes } from '@/lib/donnees-rythme'
import { createClient } from '@/lib/supabase/server'
import { RythmeBudgets } from '@/components/RythmeBudgets'
import { nombre, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Media planning' }

type Etape = 'apreparer' | 'prete' | 'brouillon' | 'suivie'
const VUES: [string, string][] = [
  ['', 'Tout'],
  ['apreparer', 'À préparer'],
  ['prete', 'Prêtes'],
  ['brouillon', 'Brouillons sur Meta'],
  ['suivie', 'Suivies'],
]

// Ce qui manque à une campagne pour partir sur Meta ; vide : elle est prête.
function manque(c: CampagneSuivie): string {
  if (c.budget_usd <= 0) return 'Il manque le budget.'
  if (c.adsets.length === 0) return 'Il manque un ad set.'
  if (c.adsets.some((a) => a.ads.length === 0)) return 'Un ad set n’a pas d’ad.'
  const ads = c.adsets.flatMap((a) => a.ads.map((x) => ({ ...x, adset: a.ordre })))
  const sans = ads.find((x) => x.creatif !== 'valide' && !x.meta_media)
  if (sans) return `Il manque le créatif validé de l’ad ${sans.adset}.${sans.ordre}.`
  if (!c.debut) return 'Il manque la date de début.'
  return ''
}

// Où en est une campagne dans le parcours : préparer → brouillon sur Meta → publiée (suivie ici en gris).
function etapeDe(c: CampagneSuivie): Etape {
  if (c.etat === 'terminee' || c.meta_publiee_le || (c.plateforme !== 'Meta' && c.etat !== 'alancer')) return 'suivie'
  if (c.meta_campagne_id) return 'brouillon'
  return manque(c) ? 'apreparer' : 'prete'
}

// Media planning : les demandes de mes clients arrivent ici ; je prépare les campagnes de leurs bons de commande
// et je crée le brouillon sur Meta. Une campagne publiée reste ici en gris pour le suivi : elle se pilote dans Media buying.
export default async function MediaPlanning({ searchParams }: { searchParams: Promise<{ vue?: string | string[]; periode?: string | string[]; du?: string | string[]; au?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const demandee = un(sp.vue)
  // La période (15/12/2026) : les campagnes dont les dates croisent la période choisie.
  const jour = aujourdhui()
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au), jour)
  const avecPeriode = (v: string) => {
    const s = new URLSearchParams([...(v ? [['vue', v]] : []), ...paramsPeriode(periode)]).toString()
    return s ? `/media-planning?${s}` : '/media-planning'
  }
  const [campagnes, demandes, { ouverts }, rythmes] = await Promise.all([listerToutesCampagnes(), listerDemandes(), listerAValider(), createClient().then((db) => lireRythmes(db, undefined, jour))])
  const planMeta = await lirePlanMeta(campagnes)
  const vue = VUES.some(([v]) => v === demandee) ? (demandee as string) : ''
  const aTraiter = demandes.filter((d) => d.etat === 'envoyee')
  const croise = (c: CampagneSuivie) => !periode.depuis || ((c.debut ?? jour) <= periode.jusqua && (c.fin ?? jour) >= periode.depuis)
  const lignes = campagnes.filter(croise).map((c) => ({ c, etape: etapeDe(c), suivi: avancement(c), m: c.meta_campagne_id ? planMeta.campagnes.get(c.meta_campagne_id) : undefined }))
  const dans = (v: string) => lignes.filter((l) => !v || l.etape === v)
  const rang: Record<Etape, number> = { prete: 0, apreparer: 1, brouillon: 2, suivie: 3 }
  const etatRang: Record<string, number> = { encours: 0, pause: 1, alancer: 2, terminee: 3 }
  const affichees = dans(vue).sort((a, b) => rang[a.etape] - rang[b.etape] || etatRang[a.c.etat] - etatRang[b.c.etat])
  // Le bon de commande où préparer une demande : celui choisi par le client, sinon son dernier ouvert.
  const bcDe = (d: DemandeSuivie) => {
    const siens = ouverts.filter((b) => b.client_id === d.client_id)
    const choisi = champsDemande(d.texte)['Bon de commande']?.split(',')[0]
    return siens.find((b) => choisi && nomBudget(b) === choisi) ?? siens[0]
  }
  const chiffres: Chiffre[] = [
    { label: 'Demandes reçues', valeur: String(aTraiter.length), note: aTraiter.length ? 'à transformer en campagne' : 'Aucune demande à traiter', ton: aTraiter.length ? 'alerte' : undefined },
    { label: 'À préparer', valeur: String(dans('apreparer').length), note: 'plan pas encore complet' },
    { label: 'Prêtes', valeur: String(dans('prete').length), note: 'brouillon à créer sur Meta' },
    { label: 'Suivies', valeur: String(dans('suivie').length), note: 'publiées, en pause ou terminées' },
  ]

  return (
    <>
      <Entete
        titre="Media planning"
        sous="Tu prépares les campagnes de tes clients et tu crées le brouillon sur Meta. Une fois publiée, une campagne reste ici en gris pour le suivi : elle se pilote dans Media buying."
        actions={<ChoixDates chemin="/media-planning" autres={new URLSearchParams(demandee ? [['vue', demandee]] : []).toString()} cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={jour} />}
      />
      <Tuiles chiffres={chiffres} />

      <RythmeBudgets rythmes={rythmes} jour={jour} />

      <section className="bloc pile" style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
        <div className="ligne entre" style={{ padding: '18px 20px 12px' }}>
          <h2>Demandes reçues</h2>
          <Link href="/demandes" className="lien petit">
            Toutes les demandes
          </Link>
        </div>
        {aTraiter.length === 0 ? (
          <p className="sous" style={{ padding: '0 20px 18px' }}>Aucune demande à traiter. Elles arrivent ici depuis l’espace de tes clients.</p>
        ) : (
          aTraiter.map((d) => {
            const c = champsDemande(d.texte)
            const resume = [c['Plateforme'], c['Objectif de campagne'] ?? c['Objectif'], c['Zone'], c['Budget souhaité']].filter(Boolean).join(', ')
            const bc = bcDe(d)
            return (
              <div key={d.id} className="ligne" style={{ gap: 14, padding: '14px 20px', borderTop: '1px solid var(--filet)', flexWrap: 'wrap' }}>
                <span className="pastille-icone" aria-hidden="true">
                  <Icone nom="envoi" taille={17} />
                </span>
                <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                  <div>
                    <span className="fort">{d.client_nom}</span>
                    <span className="sous"> · reçue le {dateFr(jourDe(d.created_at))}</span>
                  </div>
                  <div className="sous" style={{ overflowWrap: 'anywhere' }}>{resume || 'Demande de campagne'}</div>
                </div>
                <Link href={`/demandes?client=${d.client_id}`} className="lien petit">
                  Voir la demande
                </Link>
                <Link href={bc ? `/plan/campagne?budget=${bc.id}&demande=${d.id}` : `/clients/${d.client_id}`} className={classeBouton('principal')} style={{ whiteSpace: 'nowrap' }}>
                  {bc ? 'Préparer la campagne' : 'Ouvrir un bon de commande'}
                </Link>
              </div>
            )
          })
        )}
      </section>

      <section className="bloc pile" style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
        <div className="ligne entre" style={{ padding: '18px 20px 14px', flexWrap: 'wrap', gap: 12 }}>
          <h2>Plan des campagnes</h2>
          <nav className="onglets controle" aria-label="Filtrer par étape">
            {VUES.map(([v, label]) => (
              <Link key={v} href={avecPeriode(v)} aria-current={vue === v ? 'true' : undefined} scroll={false}>
                {label}
                <span>{dans(v).length}</span>
              </Link>
            ))}
          </nav>
        </div>
        {affichees.length === 0 ? (
          <p className="sous" style={{ padding: '0 20px 18px' }}>
            {campagnes.length === 0 ? 'Aucune campagne pour l’instant. Prépare une demande, ou ouvre le plan d’un bon de commande depuis la fiche d’un client.' : 'Aucune campagne ici.'}
          </p>
        ) : (
          <div className="tableau" style={{ borderTop: '1px solid var(--filet)' }}>
            <table style={{ minWidth: 1080 }}>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  <th scope="col">Étape</th>
                  <th scope="col" className="num">Budget</th>
                  <th scope="col" className="num">Dépensé</th>
                  <th scope="col" className="num">Résultats</th>
                  <th scope="col" className="num">Objectif calculé</th>
                  <th scope="col" className="num">Écart</th>
                </tr>
              </thead>
              <tbody>
                {affichees.map(({ c, etape, suivi, m }) => {
                  const plan = `/clients/${c.budget.client_id}/budgets/${c.budget.id}`
                  const editeur = `${plan}/editeur?campagne=${c.id}`
                  const gris = etape === 'suivie'
                  const pasDemarree = c.etat === 'alancer' && !c.meta_publiee_le
                  const resultat = m && m.resultats !== null ? m.resultats : suivi.resultat
                  const aide = etape === 'apreparer' ? manque(c) : etape === 'prete' ? 'Tout est rempli.' : etape === 'brouillon' ? 'À publier dans Media buying.' : c.etat === 'terminee' ? `Arrêtée${c.arretee_le ? ` le ${dateFr(c.arretee_le)}` : ''} · budget ramené à ce qu’elle a dépensé` : c.etat === 'pause' ? 'Budget gardé pour elle.' : c.meta_publiee_le ? `Publiée le ${dateFr(jourDe(c.meta_publiee_le))}` : ''
                  return (
                    <tr key={c.id} className={gris ? 'ligne-suivie' : undefined}>
                      <td style={{ minWidth: 330 }}>
                        <div className="deux-lignes" style={{ gap: 4 }}>
                          <Link href={editeur} className="fort" style={{ color: 'inherit', overflowWrap: 'anywhere' }}>
                            {c.nom}
                          </Link>
                          <span className="petit">
                            <Link href={`/clients/${c.budget.client_id}`} style={{ color: 'inherit' }}>{c.client_nom}</Link> ·{' '}
                            <Link href={plan} style={{ color: 'inherit' }}>{nomBudget(c.budget)}</Link> · {c.adsets.length} ad set{c.adsets.length > 1 ? 's' : ''}, {c.adsets.reduce((s, a) => s + a.ads.length, 0)} ads
                          </span>
                          <span className="ligne" style={{ gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
                            {etape === 'apreparer' && (
                              <Link href={editeur} className={classeBouton()}>
                                Continuer la préparation
                              </Link>
                            )}
                            {etape === 'prete' &&
                              (c.plateforme === 'Meta' ? (
                                <Link href={`/campagnes/envoyer/${c.id}`} className={classeBouton('principal')}>
                                  <Icone nom="envoi" />
                                  Créer le brouillon sur Meta
                                </Link>
                              ) : (
                                <Link href={`/plan/actions?id=${c.id}`} className={classeBouton('principal')}>
                                  Lancer
                                </Link>
                              ))}
                            {etape === 'brouillon' && (
                              <Link href="/media-buying?vue=brouillons" className="lien petit">
                                Ouvrir dans Media buying ›
                              </Link>
                            )}
                            {gris && c.etat !== 'terminee' && c.meta_campagne_id && (
                              <Link href={`/media-buying?q=${encodeURIComponent(c.nom)}`} className="lien petit">
                                Voir dans Media buying ›
                              </Link>
                            )}
                            {c.etat === 'terminee' && c.budget.etat === 'ouvert' && (
                              <Link href={`/plan/relancer-terminee?id=${c.id}`} className={classeBouton()}>
                                <Icone nom="cycle" />
                                Relancer
                              </Link>
                            )}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="deux-lignes" style={{ gap: 5, alignItems: 'flex-start' }}>
                          {etape === 'apreparer' && <Pastille genre="attention" icone="crayon">À préparer</Pastille>}
                          {etape === 'prete' && <Pastille genre="ok" icone="coche">Prête</Pastille>}
                          {etape === 'brouillon' && <Pastille genre="attention" icone="envoi">Brouillon sur Meta</Pastille>}
                          {gris && c.etat === 'terminee' && <Pastille genre="discret" icone="croix">Terminée</Pastille>}
                          {gris && c.etat === 'pause' && <Pastille genre="attention" icone="horloge">En pause</Pastille>}
                          {gris && c.etat !== 'terminee' && c.etat !== 'pause' && <Pastille genre="ok" icone="megaphone">{m ? m.diffusion.label : 'En diffusion'}</Pastille>}
                          {aide && <span className="petit" style={{ maxWidth: 240 }}>{aide}</span>}
                        </div>
                      </td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>{usd(c.budget_usd)}</td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>{pasDemarree ? '—' : m?.depense ? m.depense.dit : usd(suivi.depense)}</td>
                      <td className="num">
                        {pasDemarree ? (
                          '—'
                        ) : (
                          <div className="deux-lignes">
                            <span className="fort">{nombre(resultat)}</span>
                            <span className="petit">{m?.resultatsNom || resultatsDe(c)}</span>
                          </div>
                        )}
                      </td>
                      <td className="num">
                        {c.objectif_calcule > 0 ? (
                          <div className="deux-lignes">
                            <span className="fort">{nombre(c.objectif_calcule)}</span>
                            <span className="petit">{resultatsDe(c)}</span>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="num">{pasDemarree ? '—' : <Ecart resultat={suivi.resultat} objectif={c.objectif_calcule} retard={suivi.retard} />}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Remarque>Lignes grises : publiées chez Meta, en lecture seule ici. En pause, le budget reste réservé ; terminée, ce qu’elle n’a pas dépensé revient au reste à répartir du bon de commande.</Remarque>
    </>
  )
}
