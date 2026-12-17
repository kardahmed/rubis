import { createHash } from 'node:crypto'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { CorpsRapport } from '@/components/OngletRapport'
import { aujourdhui } from '@/lib/calculs'
import { direPeriode, lireRapportPublic } from '@/lib/rapport'

export const metadata: Metadata = { title: 'Rapport de vos campagnes', robots: { index: false, follow: false } }

// Le rapport d'un client ouvert par son lien (onglet « Rapport » de sa fiche, maquette validée le 17/12/2026), sans compte :
// le même rapport que dans sa fiche, pour la période du lien.
async function Rapport({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) notFound()
  const jour = aujourdhui()
  const r = await lireRapportPublic(createHash('sha256').update(jeton).digest('hex'), jour)
  if (!r) notFound()
  return (
    <div className="cadre-rapport">
      <div className="ligne entre" style={{ alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div className="deux-lignes" style={{ gap: 4 }}>
          <h1 style={{ fontSize: 22 }}>Rapport de vos campagnes</h1>
          <span className="sous">
            {r.client}, {direPeriode(r.periode, jour)}
          </span>
        </div>
        {r.agence && <span className="fort">{r.agence}</span>}
      </div>
      <CorpsRapport ads={r.ads} jour={jour} bc={r.bc} />
    </div>
  )
}

export default function RapportPublic({ params }: { params: Promise<{ jeton: string }> }) {
  return (
    <div className="fond">
      <main className="rapport-public">
        <Suspense fallback={<p className="attente">Chargement…</p>}>
          <Rapport params={params} />
        </Suspense>
      </main>
    </div>
  )
}
