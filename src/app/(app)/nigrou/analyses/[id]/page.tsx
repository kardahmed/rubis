import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BoutonAnalyse, BoutonDecision, RelireBientot } from '@/components/Analyse'
import { EnteteNigrou } from '@/components/EnteteNigrou'
import { PastillePreuve } from '@/components/Preuve'
import { Icone, Message, Tuiles } from '@/components/ui'
import { dateFr, jourDe } from '@/lib/calculs'
import { lireAnalyse, lirePlan, type AnalyseLue } from '@/lib/donnees-analyses'
import type { Appui } from '@/lib/connaissances'
import { iaActive } from '@/lib/nigrou'
import { GENRES_ACTION, OU_LE_VOIR, type Ou } from '@/lib/nigrou-analyse'
import { periodeDite, tuilesDe } from '@/lib/nigrou-lecture'
import { direCout } from '@/lib/reperes'
import { changerPlan, deciderConseil, lancerAnalyse } from '../actions'

export const metadata: Metadata = { title: 'Nigrou, analyse' }

// « Où le voir » : l'écran de Rubis qui montre le chiffre. Sans bon de commande, le bilan n'existe pas encore.
function lienVers(ou: Ou, a: AnalyseLue): string | null {
  const sel = encodeURIComponent(a.campagnes.slice(0, 40).join(','))
  if (ou === 'campagnes') return `/media-buying?sel=${sel}`
  if (ou === 'ensembles') return `/media-buying?niveau=adsets&sel=${sel}`
  if (ou === 'pubs' || ou === 'colonnes') return `/media-buying?niveau=ads&sel=${sel}`
  if (ou === 'reperes') return '/mes-informations/comptes-pub/reperes'
  return a.client_id && a.budget_id ? `/clients/${a.client_id}/budgets/${a.budget_id}/bilan` : null
}

// Les connaissances validées sur lesquelles un constat ou une action s'appuie : la pastille de leur preuve, la phrase au survol.
const Appuis = ({ codes, savoir }: { codes?: string[]; savoir: Map<string, Appui> }) => (
  <>
    {(codes ?? []).flatMap((c) => {
      const k = savoir.get(c)
      return k
        ? [
            <span key={c} title={k.phrase}>
              <PastillePreuve preuve={k.preuve} />
            </span>,
          ]
        : []
    })}
  </>
)

const Doute = ({ nombres }: { nombres?: string[] }) =>
  nombres && nombres.length > 0 ? (
    <span className="analyse-doute">
      <Icone nom="alerte" taille={14} />
      {nombres.length > 1 ? 'Chiffres que Rubis n’a pas retrouvés' : 'Chiffre que Rubis n’a pas retrouvé'} dans tes données : {nombres.join(' ; ')}
    </span>
  ) : null

// Nigrou, l'analyse d'un client (maquette validée le 16/12/2026) : ce que disent les chiffres, ce que Nigrou ferait,
// ce qu'il ne sait pas. Chaque constat porte sa preuve et l'écran où la voir.
export default async function PageAnalyse({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const a = await lireAnalyse(id)
  if (!a) notFound()
  const d = a.dossier
  const r = a.etat === 'faite' ? a.resultat : null
  const campagnes = Array.isArray(d.campagnes) ? d.campagnes : []
  const periode = (d.periode ?? {}) as { du?: string | null; au?: string | null }
  const jour = dateFr(jourDe(a.cree_le))
  const savoir = new Map((Array.isArray(d.connaissances) ? (d.connaissances as Appui[]) : []).map((k) => [k.code, k]))
  const doutes = r ? [...(r.verdict.a_verifier ?? []), ...r.constats.flatMap((c) => c.a_verifier ?? []), ...r.actions.flatMap((x) => x.a_verifier ?? [])].length : 0
  // Le plan du client : ce qu'Ahmad a décidé sur les conseils de Nigrou. « null » : la table n'est pas encore dans la base.
  const plan = r ? await lirePlan(a) : null
  const decisions = new Map((plan ?? []).filter((l) => l.analyse_id === a.id).map((l) => [l.rang, l]))
  const auPlan = (plan ?? []).filter((l) => l.etat !== 'ecarte').sort((x, y) => Number(x.etat === 'fait') - Number(y.etat === 'fait'))
  return (
    <>
      <EnteteNigrou
        onglet="analyses"
        retour={{ href: '/nigrou/analyses', label: 'Analyses' }}
        titre={a.titre}
        sous={`${a.sous} · ${campagnes.length} campagne${campagnes.length > 1 ? 's' : ''}${periode.du && periode.au ? `, ${periodeDite(periode.du, periode.au)}` : ''} · analyse du ${jour}`}
        actions={
          iaActive() && a.etat !== 'attente' ? (
            <form action={lancerAnalyse}>
              <input type="hidden" name="cle" value={a.cle} />
              <BoutonAnalyse attente="Un instant…">Refaire l’analyse</BoutonAnalyse>
            </form>
          ) : undefined
        }
      />
      {a.etat === 'attente' && (
        <>
          <RelireBientot />
          <section className="bloc analyse-verdict" aria-live="polite">
            <span className="petit">En cours</span>
            <p className="phrase">Nigrou lit les chiffres de ce client…</p>
            <p className="suite">Cela prend une à trois minutes. Tu peux quitter cette page : l’analyse continue, et tu la retrouveras dans la liste.</p>
          </section>
        </>
      )}
      {a.etat === 'erreur' && <Message genre="erreur">{a.erreur || 'L’analyse n’a pas abouti. Relance-la.'}</Message>}
      {a.etat === 'interrompue' && <Message genre="erreur">Cette analyse a été interrompue avant la fin (le serveur a redémarré). Relance-la avec « Refaire l’analyse ».</Message>}
      {a.etat === 'faite' && !r && <Message genre="erreur">Cette analyse est illisible. Relance-la.</Message>}
      {r && (
        <section className="bloc analyse-verdict">
          <span className="petit">En deux phrases</span>
          <p className="phrase">{r.verdict.phrase}</p>
          <p className="suite">{r.verdict.suite}</p>
          <Doute nombres={r.verdict.a_verifier} />
        </section>
      )}
      <Tuiles chiffres={tuilesDe(d, Boolean(a.budget_id))} />
      {r && (
        <>
          <section className="bloc" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="ligne entre" style={{ padding: '18px 20px 14px', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
              <div className="pile" style={{ gap: 4, minWidth: 0 }}>
                <h2>Ce que disent les chiffres</h2>
                <p className="sous" style={{ margin: 0 }}>
                  Tout vient de tes campagnes, lues le {jour}. Rubis a refait chaque calcul de Nigrou.
                </p>
              </div>
              {doutes === 0 ? (
                <span className="pastille ok">
                  <Icone nom="coche" taille={14} />
                  Vérifié chez toi
                </span>
              ) : (
                <span className="pastille attention">
                  <Icone nom="alerte" taille={14} />
                  {doutes} chiffre{doutes > 1 ? 's' : ''} à vérifier
                </span>
              )}
            </div>
            <div className="tableau" style={{ borderTop: '1px solid var(--filet)' }}>
              <table style={{ minWidth: 900 }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '43%' }}>
                      Ce que je vois
                    </th>
                    <th scope="col" style={{ width: '36%' }}>
                      La preuve
                    </th>
                    <th scope="col" style={{ width: '21%' }}>
                      Où le voir
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {r.constats.map((c, i) => {
                    const href = lienVers(c.ou, a)
                    return (
                      <tr key={i}>
                        <td>
                          <div className="analyse-constat">
                            <b>{c.titre}</b>
                            <span>{c.detail}</span>
                            <Appuis codes={c.appuis} savoir={savoir} />
                            <Doute nombres={c.a_verifier} />
                          </div>
                        </td>
                        <td>
                          <span className="analyse-preuve">{c.preuve}</span>
                        </td>
                        <td>
                          {href ? (
                            <Link href={href} className="lien">
                              {OU_LE_VOIR[c.ou] ?? 'Media buying'}
                            </Link>
                          ) : (
                            <span className="sous">{OU_LE_VOIR[c.ou] ?? ''}</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bloc" id="conseils" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="pile" style={{ gap: 4, padding: '18px 20px 14px' }}>
              <h2>Ce que je ferais, dans l’ordre</h2>
              <p className="sous" style={{ margin: 0 }}>
                Chaque conseil s’appuie sur un constat du tableau. Je propose, tu décides : rien ne part sur Meta sans ta confirmation, et je ne propose jamais de date de fin.
              </p>
            </div>
            {r.actions.length === 0 ? (
              <p className="sous" style={{ padding: '0 20px 20px', margin: 0 }}>Rien à proposer avec ces chiffres.</p>
            ) : (
              <ol className="analyse-actions">
                {r.actions.map((x, i) => {
                  const decision = decisions.get(i)
                  // Un conseil qui a son propre écran : la règle se crée chez Nigrou, les ventes se saisissent dans le bilan.
                  const bilan = x.genre === 'resultats' && a.client_id && a.budget_id ? `/clients/${a.client_id}/budgets/${a.budget_id}/bilan` : null
                  return (
                    <li key={i} className={decision?.etat === 'ecarte' ? 'ecarte' : undefined}>
                      <span className="analyse-numero" aria-hidden="true">
                        {i + 1}
                      </span>
                      <div className="analyse-action">
                        <div className="ligne" style={{ flexWrap: 'wrap', gap: '6px 10px' }}>
                          <b>{x.titre}</b>
                          <span className="analyse-genre">{GENRES_ACTION[x.genre] ?? x.genre}</span>
                          <Appuis codes={x.appuis} savoir={savoir} />
                        </div>
                        <span className="petit">{x.pourquoi}</span>
                        <Doute nombres={x.a_verifier} />
                      </div>
                      <div className="analyse-boutons">
                        {decision ? (
                          <>
                            <span className={`pastille ${decision.etat === 'ecarte' ? 'discret' : 'ok'}`}>
                              {decision.etat !== 'ecarte' && <Icone nom="coche" taille={14} />}
                              {decision.etat === 'plan' ? 'Au plan' : decision.etat === 'fait' ? `Fait le ${dateFr(decision.fait_le)}` : 'Pas maintenant'}
                            </span>
                            {decision.etat !== 'fait' && (
                              <form action={changerPlan}>
                                <input type="hidden" name="id" value={decision.id} />
                                <input type="hidden" name="vers" value="retirer" />
                                <input type="hidden" name="analyse" value={a.id} />
                                <input type="hidden" name="ancre" value="conseils" />
                                <BoutonDecision discret>{decision.etat === 'ecarte' ? 'Remettre' : 'Retirer du plan'}</BoutonDecision>
                              </form>
                            )}
                          </>
                        ) : (
                          <>
                            {x.genre === 'regle' && (
                              <Link href="/nigrou#regles" className="btn principal bas">
                                Créer la règle
                              </Link>
                            )}
                            {bilan && (
                              <Link href={bilan} className="btn controle bas">
                                Saisir les résultats
                              </Link>
                            )}
                            {plan && x.genre !== 'regle' && !bilan && (
                              <form action={deciderConseil}>
                                <input type="hidden" name="analyse" value={a.id} />
                                <input type="hidden" name="rang" value={i} />
                                <input type="hidden" name="choix" value="plan" />
                                <BoutonDecision>Mettre au plan</BoutonDecision>
                              </form>
                            )}
                            {plan && (
                              <form action={deciderConseil}>
                                <input type="hidden" name="analyse" value={a.id} />
                                <input type="hidden" name="rang" value={i} />
                                <input type="hidden" name="choix" value="ecarte" />
                                <BoutonDecision>Pas maintenant</BoutonDecision>
                              </form>
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>

          <div className="analyse-deux">
            <section className="bloc" style={{ padding: 0 }}>
              <div style={{ padding: '18px 20px 12px' }}>
                <h2>Ce que je ne sais pas</h2>
              </div>
              <ul className="analyse-inconnus">
                {r.inconnus.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </section>
            {plan && (
              <section className="bloc" id="plan" style={{ padding: 0 }}>
                <div className="pile" style={{ gap: 4, padding: '18px 20px 14px' }}>
                  <h2>Le plan de ce client</h2>
                  <p className="sous" style={{ margin: 0 }}>
                    Ce que tu mets au plan reste ici, avec sa date.
                  </p>
                </div>
                {auPlan.length === 0 ? (
                  <p className="plan-vide">Rien au plan pour l’instant.</p>
                ) : (
                  <ul className="plan-liste">
                    {auPlan.map((l) => (
                      <li key={l.id}>
                        <div className="plan-ligne">
                          <b>{l.titre}</b>
                          <span className="petit">
                            {GENRES_ACTION[l.genre] ?? l.genre} · {l.etat === 'fait' ? `fait le ${dateFr(l.fait_le)}` : `au plan depuis le ${dateFr(jourDe(l.cree_le))}`}
                          </span>
                        </div>
                        <div className="analyse-boutons">
                          <form action={changerPlan}>
                            <input type="hidden" name="id" value={l.id} />
                            <input type="hidden" name="vers" value={l.etat === 'fait' ? 'plan' : 'fait'} />
                            <input type="hidden" name="analyse" value={a.id} />
                            <BoutonDecision>{l.etat === 'fait' ? 'Pas encore fait' : 'C’est fait'}</BoutonDecision>
                          </form>
                          {l.etat === 'plan' && (
                            <form action={changerPlan}>
                              <input type="hidden" name="id" value={l.id} />
                              <input type="hidden" name="vers" value="retirer" />
                              <input type="hidden" name="analyse" value={a.id} />
                              <BoutonDecision discret>Retirer</BoutonDecision>
                            </form>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
          <p className="sous" style={{ margin: 0, maxWidth: '112ch' }}>
            Tous les chiffres de cette page sont les tiens, lus le {jour}. Écrit par Nigrou avec {a.modele || 'l’IA'}
            {a.cout_usd !== null ? ` : cette analyse a coûté ${direCout(a.cout_usd)}.` : '.'}
          </p>
        </>
      )}
    </>
  )
}
