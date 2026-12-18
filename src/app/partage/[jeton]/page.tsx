import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ChampsBriefPage, DetailsBlocs, TableVisuels } from '@/components/Projets'
import { dateFr } from '@/lib/calculs'
import { versBlocs, versBriefPage, versVisuels } from '@/lib/missions'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Design', robots: { index: false, follow: false } }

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
        <TableVisuels visuels={visuels} />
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
