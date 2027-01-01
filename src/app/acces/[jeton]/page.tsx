import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { ParcoursAcces } from '@/components/ParcoursAcces'
import { etapesDe, partenaireDe } from '@/lib/acces'
import { ranger } from '@/lib/acces-clients'
import { bmDe, creneauxDuMoment, ouvrirAcces } from '@/lib/donnees-acces'
import { lienWhatsApp } from '@/lib/espace'

export const metadata: Metadata = { title: 'Vos accès', robots: { index: false, follow: false } }

// Le lien ouvert par le client sur son téléphone (maquette validée le 01/01/2027) : il donne l'accès à ses comptes, étape
// par étape, sans compte ni mot de passe.
async function Parcours({ params }: { params: Promise<{ jeton: string }> }) {
  await connection()
  const { jeton } = await params
  const o = await ouvrirAcces(jeton)
  if (!o || !o.elements.length)
    return (
      <div className="ac-corps">
        <h1>Ce lien n’est plus actif</h1>
        <p className="sous">Demandez un nouveau lien à votre agence.</p>
      </div>
    )
  const plateformes = [...new Set(ranger(o.elements).map((e) => e.plateforme))]
  return (
    <ParcoursAcces
      jeton={jeton}
      agence={o.agence.nom || 'Votre agence'}
      client={o.client.nom}
      depart={{ etape: o.lien.ouvert_le ? o.lien.etape : 'accueil', bm: o.lien.bm, envoyees: o.lien.infos.envoyees ?? [], bmNom: o.lien.infos.bm_nom ?? '', appel: o.lien.blocage === 'appel' ? o.lien.appel_le : null }}
      depuis={ranger(o.elements).map(({ plateforme, element, nom, compte, fait_le, recu_le, sans }) => ({ plateforme, element, nom: element === 'page' ? nom : '', compte, fait_le, recu_le, sans }))}
      bm={bmDe(o.agence.partenaires)}
      consignes={Object.fromEntries(plateformes.filter((p) => p !== 'Meta').map((p) => [p, { id: partenaireDe(o.agence.partenaires, p).id, etapes: etapesDe(partenaireDe(o.agence.partenaires, p)) }]))}
      creneaux={creneauxDuMoment()}
      whatsapp={lienWhatsApp(o.agence.telephone)}
      espace={o.espace}
    />
  )
}

export default function Acces({ params }: { params: Promise<{ jeton: string }> }) {
  return (
    <div className="fond ac-fond">
      <main className="ac-ecran">
        <Suspense fallback={<p className="attente">Chargement…</p>}>
          <Parcours params={params} />
        </Suspense>
      </main>
    </div>
  )
}
