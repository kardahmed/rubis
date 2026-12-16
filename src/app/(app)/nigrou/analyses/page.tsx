import type { Metadata } from 'next'
import Link from 'next/link'
import { BoutonAnalyse, RelireBientot } from '@/components/Analyse'
import { EnteteNigrou } from '@/components/EnteteNigrou'
import { Message, Tuiles } from '@/components/ui'
import { dernieresAnalyses, lireRetours, listerPerimetres } from '@/lib/donnees-analyses'
import { usd } from '@/lib/format'
import { iaActive } from '@/lib/nigrou'
import { ETATS_VERDICT, type EtatVerdict } from '@/lib/nigrou-analyse'
import { lancerAnalyse, lancerToutes } from './actions'

export const metadata: Metadata = { title: 'Nigrou, analyses' }

const PROBLEMES: Record<string, string> = {
  cle: 'Il manque la clé de l’IA. Ajoute ANTHROPIC_API_KEY dans les variables de l’hébergement (Hostinger), puis relance l’analyse.',
  perimetre: 'Ces campagnes ne sont plus dans la liste. Recharge la page.',
  dossier: 'Rubis n’a pas pu calculer les chiffres de ces campagnes. Réessaie.',
  table: 'Rubis n’a pas pu enregistrer l’analyse. Réessaie.',
}
const LEGENDE: [EtatVerdict, string][] = [
  ['rentable', 'Le retour saisi (chiffre d’affaires pour 1 DA de pub) dépasse celui que tu vises pour ce client.'],
  ['a_corriger', 'Le retour est en dessous, ou un coût monte sans que Nigrou sache pourquoi.'],
  ['inconnu', 'Pas de ventes saisies. Il le dit, et te propose de les demander au client.'],
]
const Etat = ({ v }: { v: EtatVerdict }) => <span className={`pastille ${ETATS_VERDICT[v][1]}`.trim()}>{ETATS_VERDICT[v][0]}</span>

// Nigrou, Analyses (maquette validée le 16/12/2026) : chaque client, ce que Nigrou en dit, et s'il est rentable.
// Une ligne par bon de commande ou avance qui a des campagnes chez Meta, et une ligne par lot pas encore attribué
// que Rubis reconnaît au nom ou au tag Meta. Rentable se juge sur les ventes saisies : sans elles, « On ne sait pas ».
export default async function Analyses({ searchParams }: { searchParams: Promise<{ probleme?: string | string[] }> }) {
  const sp = await searchParams
  const probleme = typeof sp.probleme === 'string' ? PROBLEMES[sp.probleme] : undefined
  const perimetres = await listerPerimetres()
  const [analyses, { retours, vises }] = await Promise.all([dernieresAnalyses(), lireRetours(perimetres)])
  const cle = iaActive()
  const compte = (v: EtatVerdict) => perimetres.filter((p) => analyses?.get(p.cle)?.verdict === v).length
  const enCours = perimetres.filter((p) => analyses?.get(p.cle)?.etat === 'attente').length
  return (
    <>
      <EnteteNigrou
        onglet="analyses"
        sous="Il lit tes campagnes, tes résultats réels et tes repères maison, et te dit pour chaque client où va l’argent. Il propose, tu décides."
        actions={
          cle && perimetres.length > 0 ? (
            <form action={lancerToutes}>
              <BoutonAnalyse attente="Nigrou prépare les dossiers…">Refaire toutes les analyses</BoutonAnalyse>
            </form>
          ) : undefined
        }
      />
      {enCours > 0 && <RelireBientot />}
      {probleme && <Message genre="erreur">{probleme}</Message>}
      {!cle && (
        <Message genre="erreur">
          Il manque la clé de l’IA : Nigrou ne peut pas encore analyser. Ajoute ANTHROPIC_API_KEY dans les variables de l’hébergement (Hostinger). Elle ne s’écrit jamais dans Rubis.
        </Message>
      )}
      {analyses === null && <Message genre="erreur">La table des analyses n’est pas encore installée dans la base.</Message>}
      <Tuiles
        chiffres={[
          { label: 'Rentables', valeur: String(compte('rentable')), note: 'Le retour dépasse ce que tu vises' },
          { label: 'À corriger', valeur: String(compte('a_corriger')), note: 'Retour trop bas, ou un coût qui monte' },
          { label: 'On ne sait pas', valeur: String(compte('inconnu')), note: 'Aucune vente saisie' },
          { label: 'À l’arrêt', valeur: String(compte('arret')), note: 'Rien ne tourne' },
        ]}
      />
      <section className="bloc" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="pile" style={{ gap: 4, padding: '18px 20px 14px' }}>
          <h2>Tes clients</h2>
          <p className="sous" style={{ margin: 0 }}>
            Une phrase par client, écrite avec ses chiffres. Les preuves sont dans son analyse.
            {enCours > 0 ? ` ${enCours} analyse${enCours > 1 ? 's' : ''} en cours : la page se met à jour toute seule.` : ''}
          </p>
        </div>
        {perimetres.length === 0 ? (
          <p className="sous" style={{ padding: '0 20px 20px', margin: 0 }}>
            Aucune campagne à analyser pour l’instant : il faut une campagne diffusée chez Meta, attribuée à un bon de commande ou reconnaissable à son nom ou à son tag.
          </p>
        ) : (
          <div className="tableau" style={{ borderTop: '1px solid var(--filet)' }}>
            <table style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: '24%' }}>
                    Client et budget
                  </th>
                  <th scope="col" style={{ width: '41%' }}>
                    Ce que dit Nigrou
                  </th>
                  <th scope="col" className="num" style={{ width: '12%' }}>
                    Retour
                  </th>
                  <th scope="col" style={{ width: '13%' }}>
                    État
                  </th>
                  <th scope="col" style={{ width: '10%' }}>
                    Analyse
                  </th>
                </tr>
              </thead>
              <tbody>
                {perimetres.map((p) => {
                  const a = analyses?.get(p.cle)
                  const r = p.budget_id ? retours.get(p.budget_id) : undefined
                  const vise = p.client_id ? vises.get(p.client_id) : undefined
                  return (
                    <tr key={p.cle}>
                      <td>
                        <div className="deux-lignes">
                          <span className="fort" style={{ overflowWrap: 'anywhere' }}>
                            {p.titre}
                          </span>
                          <span className="petit">
                            {p.sous} · {usd(p.dollars)} dépensés
                          </span>
                        </div>
                      </td>
                      <td>
                        {a?.etat === 'faite' ? (
                          <span className="analyse-avis">{a.phrase}</span>
                        ) : (
                          <span className="sous">
                            {a?.etat === 'attente' ? 'Nigrou lit ses chiffres…' : a ? 'La dernière analyse n’a pas abouti. Ouvre-la pour la relancer.' : 'Pas encore analysé.'}
                          </span>
                        )}
                      </td>
                      <td className="num">
                        <div className="analyse-retour">
                          <b>{r?.retour ? `× ${r.retour}` : '—'}</b>
                          <span className="petit">{r?.retour ? (vise ? `visé : × ${String(vise).replace('.', ',')}` : 'pas de retour visé') : a?.verdict === 'arret' ? 'à l’arrêt' : 'ventes non saisies'}</span>
                        </div>
                      </td>
                      <td>{a?.verdict ? <Etat v={a.verdict} /> : <span className="pastille discret">{a?.etat === 'attente' ? 'En cours' : 'Pas analysé'}</span>}</td>
                      <td>
                        {a ? (
                          <Link href={`/nigrou/analyses/${a.id}`} className="lien">
                            Ouvrir
                          </Link>
                        ) : cle ? (
                          <form action={lancerAnalyse}>
                            <input type="hidden" name="cle" value={p.cle} />
                            <BoutonAnalyse attente="Un instant…">Analyser</BoutonAnalyse>
                          </form>
                        ) : (
                          <span className="sous">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="analyse-legende">
          {LEGENDE.map(([v, t]) => (
            <div key={v}>
              <Etat v={v} />
              <span className="petit">{t}</span>
            </div>
          ))}
        </div>
      </section>
      <p className="sous" style={{ margin: 0, maxWidth: '112ch' }}>
        Le retour visé se règle sur la fiche de chaque client. Une analyse lit un client à la fois et prend une à trois minutes ; son coût s’affiche sur sa page.
      </p>
    </>
  )
}
