import type { Metadata } from 'next'
import { TableReperes } from '@/components/TableReperes'
import { Entete } from '@/components/ui'
import { listerCampagnesMeta } from '@/lib/donnees-campagnes-meta'
import { lireReperes } from '@/lib/donnees-reperes'
import { objectifMeta } from '@/lib/meta-libelles'
import { NOTES, direCout, noter } from '@/lib/reperes'

export const metadata: Metadata = { title: 'Repères maison' }

// Repères maison (ligne 7, maquette validée le 15/12/2026) : mes vrais coûts passés, par objectif et par pays, sur tous mes comptes Meta.
export default async function ReperesMaison() {
  const metas = await listerCampagnesMeta()
  const reperes = await lireReperes(metas)
  // Un objectif qui n'a qu'une campagne ne dit rien : il n'est listé que si j'y ai réglé un coût.
  const visibles = reperes.liste.filter((r) => r.n >= 2 || reperes.couts[r.cle] !== undefined)
  // Quelques campagnes notées, celles qui diffusent d'abord, puis les plus dépensières.
  const exemples = metas
    .flatMap((m) => {
      const t = m.totaux
      const dollars = t ? (m.compte.devise === 'USD' ? t.depense : t.dollars) : null
      const r = t ? reperes.de(m.id, t.resultat_type) : undefined
      if (!t || !r || dollars === null || !t.resultats) return []
      const cout = (dollars / t.resultats) * (r.mille ? 1000 : 1)
      const note = noter(cout, r)
      return note ? [{ id: m.id, nom: m.nom, objectif: objectifMeta(m.objectif), cout, note, diffuse: m.diffuse, dollars }] : []
    })
    .sort((a, b) => Number(b.diffuse) - Number(a.diffuse) || b.dollars - a.dollars)
    .slice(0, 5)
  return (
    <>
      <Entete
        retour={{ href: '/mes-informations/comptes-pub', label: 'Comptes pub et coûts' }}
        titre="Repères maison"
        sous="Mes informations, Comptes pub. Tes vrais coûts passés, par objectif et par pays, sur tous tes comptes Meta."
      />
      <TableReperes reperes={visibles} couts={reperes.couts} seuls={reperes.liste.length - visibles.length} />
      {exemples.length > 0 && (
        <section className="bloc reperes-exemples">
          <b>Dans Media buying : chaque coût est noté</b>
          {exemples.map((e) => (
            <div key={e.id} className="ligne entre">
              <span className="sous reperes-nom">
                {e.nom} · {e.objectif}
              </span>
              <span className="ligne" style={{ gap: 10, flexWrap: 'nowrap' }}>
                <b>{direCout(e.cout)}</b>
                <span className={`creatif-badge ${NOTES[e.note][0]}`}>{NOTES[e.note][1]}</span>
              </span>
            </div>
          ))}
        </section>
      )}
    </>
  )
}
