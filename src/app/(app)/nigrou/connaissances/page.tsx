import type { Metadata } from 'next'
import Link from 'next/link'
import { EnteteNigrou } from '@/components/EnteteNigrou'
import { PastilleEtatConnaissance, PastillePreuve } from '@/components/Preuve'
import { Icone, Message, classeBouton } from '@/components/ui'
import { PREUVES, type Connaissance, type Preuve } from '@/lib/connaissances'
import { listerConnaissances } from '@/lib/donnees-connaissances'
import { deciderConnaissance } from './actions'

export const metadata: Metadata = { title: 'Nigrou, connaissances' }

const FILTRES: [string, string, (k: Connaissance) => boolean][] = [
  ['', 'Toutes', () => true],
  ['valider', 'À valider', (k) => k.etat === 'valider'],
  ['validee', 'Validées', (k) => k.etat === 'validee'],
]

function Decision({ k, vers, filtre, principal, children }: { k: Connaissance; vers: 'validee' | 'refusee' | 'valider'; filtre: string; principal?: boolean; children: string }) {
  return (
    <form action={deciderConnaissance}>
      <input type="hidden" name="id" value={k.id} />
      <input type="hidden" name="vers" value={vers} />
      <input type="hidden" name="etat" value={filtre} />
      <button type="submit" className={classeBouton(principal ? 'principal' : 'secondaire')}>
        {children}
      </button>
    </form>
  )
}

const Source = ({ nom, url }: { nom: string; url: string }) =>
  url ? (
    <a href={url} target="_blank" rel="noreferrer noopener" className="lien savoir-source">
      {nom || 'Ouvrir la source'}
    </a>
  ) : nom ? (
    <span className="petit savoir-source">{nom}</span>
  ) : null

// Nigrou, Connaissances (maquette validée le 16/12/2026) : ce que Nigrou sait des plateformes et des comptes d'Ahmad.
// Chaque connaissance a sa preuve, sa source, sa date et son état. Nigrou ne se sert que de ce qu'Ahmad a validé.
export default async function Connaissances({ searchParams }: { searchParams: Promise<{ etat?: string | string[]; k?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const toutes = await listerConnaissances()
  const filtre = FILTRES.find(([c]) => c === un(sp.etat)) ?? FILTRES[0]
  const liste = (toutes ?? []).filter(filtre[2])
  const choisie = liste.find((k) => k.id === un(sp.k)) ?? liste[0] ?? null
  const adresse = (o: { etat?: string; k?: string }) => {
    const p = new URLSearchParams()
    const e = o.etat ?? filtre[0]
    if (e) p.set('etat', e)
    if (o.k) p.set('k', o.k)
    const t = p.toString()
    return t ? `/nigrou/connaissances?${t}` : '/nigrou/connaissances'
  }
  return (
    <>
      <EnteteNigrou
        onglet="connaissances"
        sous="Ce que Nigrou sait des plateformes et de tes comptes. Chaque connaissance a sa preuve, sa source et sa date. Il ne se sert que de ce que tu as validé."
        actions={
          <Link href="/nigrou/connaissances/source" className={classeBouton('principal')} scroll={false}>
            <Icone nom="plus" />
            Ajouter une source
          </Link>
        }
      />
      {toutes === null && <Message genre="erreur">La table des connaissances n’est pas encore installée dans la base.</Message>}
      <section className="bloc">
        <div className="analyse-legende" style={{ borderTop: 0 }}>
          {(Object.keys(PREUVES) as Preuve[]).map((p) => (
            <div key={p}>
              <PastillePreuve preuve={p} />
              <span className="petit">{PREUVES[p].sens}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="savoir-colonnes">
        <section className="bloc" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="ligne entre" style={{ padding: '18px 20px 14px', flexWrap: 'wrap', gap: 12 }}>
            <h2>
              {(toutes ?? []).length} connaissance{(toutes ?? []).length > 1 ? 's' : ''}
            </h2>
            <nav className="onglets controle" aria-label="Filtrer par état">
              {FILTRES.map(([c, nom, garde]) => (
                <Link key={c} href={adresse({ etat: c })} aria-current={filtre[0] === c ? 'true' : undefined} scroll={false}>
                  {nom} <span>{(toutes ?? []).filter(garde).length}</span>
                </Link>
              ))}
            </nav>
          </div>
          {liste.length === 0 ? (
            <p className="sous" style={{ padding: '0 20px 20px', margin: 0 }}>
              {filtre[0] === 'valider' ? 'Rien à valider.' : filtre[0] === 'validee' ? 'Tu n’as encore rien validé : Nigrou ne se sert d’aucune connaissance.' : 'Aucune connaissance pour l’instant.'}
            </p>
          ) : (
            <div className="tableau" style={{ borderTop: '1px solid var(--filet)' }}>
              <table>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '58%' }}>
                      Ce que Nigrou sait
                    </th>
                    <th scope="col" style={{ width: '24%' }}>
                      Preuve
                    </th>
                    <th scope="col" style={{ width: '18%' }}>
                      État
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((k) => (
                    <tr key={k.id} aria-selected={choisie?.id === k.id ? 'true' : undefined}>
                      <td>
                        <Link href={adresse({ k: k.id })} className="savoir-ligne" scroll={false}>
                          <span className="fort">{k.phrase}</span>
                          <span className="petit">{[k.source_nom, k.source_date].filter(Boolean).join(' · ')}</span>
                        </Link>
                      </td>
                      <td>
                        <PastillePreuve preuve={k.preuve} />
                      </td>
                      <td>
                        <PastilleEtatConnaissance etat={k.etat} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {choisie && (
          <section className="bloc savoir-fiche" aria-label="La connaissance choisie">
            <div className="pile" style={{ gap: 10 }}>
              <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
                <PastillePreuve preuve={choisie.preuve} />
                <PastilleEtatConnaissance etat={choisie.etat} />
              </div>
              <h2>{choisie.titre}</h2>
            </div>
            <div className="savoir-bloc">
              <h3>Ce que dit la source</h3>
              <p>{choisie.dit || choisie.phrase}</p>
              <Source nom={[choisie.source_nom, choisie.source_date].filter(Boolean).join(', ')} url={choisie.source_url} />
            </div>
            {choisie.change && (
              <div className="savoir-bloc">
                <h3>Ce que ça change pour tes campagnes</h3>
                <p>{choisie.change}</p>
              </div>
            )}
            {(choisie.ne_dit_pas || choisie.contre_url) && (
              <div className="savoir-bloc">
                <h3>Ce que ça ne dit pas</h3>
                <p>{choisie.ne_dit_pas}</p>
                <Source nom={choisie.contre_nom} url={choisie.contre_url} />
              </div>
            )}
            {choisie.usage && (
              <div className="savoir-bloc">
                <h3>Ce que j’en ferai</h3>
                <p>{choisie.usage}</p>
              </div>
            )}
            <div className="ligne" style={{ flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
              {choisie.etat !== 'validee' && (
                <Decision k={choisie} vers="validee" filtre={filtre[0]} principal>
                  Valider
                </Decision>
              )}
              <Link href={`/nigrou/connaissances/corriger?id=${choisie.id}`} className={classeBouton()} scroll={false}>
                Corriger
              </Link>
              {choisie.etat !== 'refusee' && (
                <Decision k={choisie} vers="refusee" filtre={filtre[0]}>
                  Refuser
                </Decision>
              )}
              {choisie.etat !== 'valider' && (
                <Decision k={choisie} vers="valider" filtre={filtre[0]}>
                  Remettre à valider
                </Decision>
              )}
            </div>
          </section>
        )}
      </div>
      <section className="bloc" style={{ padding: 0 }}>
        <div style={{ padding: '18px 20px 10px' }}>
          <h2>D’où viennent les connaissances</h2>
        </div>
        <div className="analyse-legende" style={{ borderTop: 0, paddingTop: 0 }}>
          <div>
            <b>Tu ajoutes une source</b>
            <span className="petit">Un lien ou un texte. Nigrou le lit et te propose ce qu’il en garde, avec ce que la source ne dit pas.</span>
          </div>
          <div>
            <b>Les connaissances de départ</b>
            <span className="petit">Sept connaissances tirées de sources relues le 16/12/2026 et de tes propres chiffres. À toi de les valider.</span>
          </div>
        </div>
      </section>
      <p className="sous" style={{ margin: 0, maxWidth: '104ch' }}>
        Une connaissance « Observé ailleurs » reste une piste tant qu’un de tes tests ne l’a pas montrée : Nigrou le dit quand il s’en sert. Une connaissance refusée ou pas encore validée ne sert à rien dans ses analyses.
      </p>
    </>
  )
}
