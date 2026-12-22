import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { DeposerFichiers } from '@/components/DepotDesigner'
import { ChampsBriefPage, DetailsBlocs, EtatVisuel, FichiersVisuel } from '@/components/Projets'
import { dateFr } from '@/lib/calculs'
import { depotOuvert } from '@/lib/depot-designer'
import { jourMois, versBlocs, versBriefPage, versVisuels, type Visuel } from '@/lib/missions'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Design', robots: { index: false, follow: false } }

// Les visuels à faire, côté designer, avec ses fichiers (dépôt : maquette validée le 22/12/2026) : il dépose ceux d'un
// visuel, qui attend alors ma validation ; une retouche demandée montre ce qu'il faut reprendre et rouvre le dépôt.
function TableDepot({ visuels, jeton, depot }: { visuels: Visuel[]; jeton: string; depot: boolean }) {
  if (!visuels.length) return <p className="sous" style={{ padding: '14px 24px' }}>Aucun visuel pour l’instant.</p>
  const vignette = (f: { id: string }) => `/partage/${jeton}/vignette?id=${f.id}`
  const deposer = (v: Visuel) => (depot ? <DeposerFichiers jeton={jeton} visuel={v.id} /> : <span className="sous">—</span>)
  const fichiers = (v: Visuel) => {
    if (v.suivi) return <span className="sous">—</span>
    if (v.statut === 'avalider')
      return (
        <FichiersVisuel fichiers={v.fichiers} vignette={vignette}>
          <span className="petit">{v.depose_le ? `Envoyés le ${jourMois(v.depose_le)}, en attente de validation` : 'En attente de validation'}</span>
        </FichiersVisuel>
      )
    if (v.statut === 'livre') return v.fichiers.length ? <FichiersVisuel fichiers={v.fichiers} vignette={vignette} /> : <span className="sous">—</span>
    if (v.statut === 'retouche')
      return (
        <div className="pile" style={{ gap: 8 }}>
          {v.retouche && <p className="pj-remarque">« {v.retouche} »</p>}
          {deposer(v)}
        </div>
      )
    return deposer(v)
  }
  return (
    <div className="tableau bloc pj-defile" style={{ margin: 0 }}>
      <table>
        <thead>
          <tr>
            <th scope="col" style={{ width: 44 }}>
              N°
            </th>
            <th scope="col">Date</th>
            <th scope="col">Format</th>
            <th scope="col">Texte sur le visuel</th>
            <th scope="col">Statut</th>
            <th scope="col">Fichiers</th>
          </tr>
        </thead>
        <tbody>
          {visuels.map((v, i) => (
            <tr key={v.id} className={v.suivi ? 'sv-ligne-suivie' : undefined}>
              <td>{i + 1}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{v.date ? dateFr(v.date) : <span className="sous">À fixer</span>}</td>
              <td>{v.format}</td>
              <td>
                <span className={v.suivi === 'annulee' ? 'barre' : undefined}>« {v.texte} »</span>
              </td>
              <td>
                <EtatVisuel v={v} />
              </td>
              <td>{fichiers(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// La page Design d'un projet, partagée avec le designer (proposition 3) : son brief, les visuels à faire, la charte et les
// formats. Sans compte, par son lien ; jamais les notes internes ni les tâches.
async function PageDesign({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) notFound()
  const supabase = await createClient()
  const { data } = await supabase.rpc('projet_partage', { p_jeton: jeton })
  const lu = data as { projet: string; client: string; titre: string; brief: unknown; echeance: string | null; blocs: unknown; visuels: unknown } | null
  if (!lu) notFound()
  const brief = versBriefPage(lu.brief)
  const blocs = versBlocs(lu.blocs)
  const visuels = versVisuels(lu.visuels)
  const depot = await depotOuvert(jeton)
  const remplis = ChampsBriefPage.filter(([cle]) => (brief as Record<string, string>)[cle])
  return (
    <div className="pile" style={{ gap: 24 }}>
      <div className="deux-lignes" style={{ gap: 4 }}>
        <h1 style={{ fontSize: 26 }}>{lu.titre}</h1>
        <span className="sous">
          {lu.client}, {lu.projet}
        </span>
      </div>
      {(remplis.length > 0 || lu.echeance) && (
        <section className="carte pile">
          <h2>Brief</h2>
          <dl className="coordonnees">
            {remplis.map(([cle, label]) => (
              <div key={cle}>
                <dt>{label}</dt>
                <dd style={{ whiteSpace: 'pre-line' }}>{(brief as Record<string, string>)[cle]}</dd>
              </div>
            ))}
            {lu.echeance && (
              <div>
                <dt>Échéance</dt>
                <dd>{dateFr(lu.echeance)}</dd>
              </div>
            )}
          </dl>
        </section>
      )}
      <section className="carte pile">
        <h2>Visuels à faire</h2>
        <TableDepot visuels={visuels} jeton={jeton} depot={depot} />
      </section>
      {blocs.length > 0 && (
        <section className="carte pile">
          <h2>Charte et formats</h2>
          <div className="pj-doc">
            <DetailsBlocs blocs={blocs} titreSection="Charte et formats" />
          </div>
        </section>
      )}
    </div>
  )
}

export default function DesignPartage({ params }: { params: Promise<{ jeton: string }> }) {
  return (
    <div className="fond">
      <main className="rapport-public">
        <Suspense fallback={<p className="attente">Chargement…</p>}>
          <PageDesign params={params} />
        </Suspense>
      </main>
    </div>
  )
}
