import type { Metadata } from 'next'
import { FormInfos } from '@/components/FormInfos'
import { LienBouton } from '@/components/ui'
import { lireProfil } from '@/lib/donnees'
import { lectureActive } from '@/lib/lecture'

export const metadata: Metadata = { title: 'Mes informations' }

export default async function MesInformations() {
  const [profil, lecture] = await Promise.all([lireProfil(), lectureActive()])
  return (
    <>
      <FormInfos profil={profil} lecture={lecture} />
      <section className="pile">
        <h2>Publicité</h2>
        <p className="sous">Tes comptes pub, tes coûts de la période et tes limites par plateforme servent au plan média.</p>
        <div className="ligne">
          <LienBouton href="/mes-informations/comptes-pub">Comptes pub et coûts</LienBouton>
          <LienBouton href="/mes-informations/limites">Limites par plateforme</LienBouton>
        </div>
      </section>
    </>
  )
}
