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
        <p className="sous">Tes comptes pub, tes coûts de la période et tes limites par plateforme servent au plan média. « Meta » et « TikTok » relient Rubis à tes comptes pub sur ces plateformes, « Google Drive » aux dossiers des créatifs de tes clients.</p>
        <div className="ligne">
          <LienBouton href="/mes-informations/comptes-pub">Comptes pub et coûts</LienBouton>
          <LienBouton href="/mes-informations/limites">Limites par plateforme</LienBouton>
          <LienBouton href="/mes-informations/meta">Meta</LienBouton>
          <LienBouton href="/mes-informations/tiktok">TikTok</LienBouton>
          <LienBouton href="/mes-informations/google">Google Drive</LienBouton>
        </div>
      </section>
      <section className="pile">
        <h2>Espaces clients</h2>
        <p className="sous">Tes identifiants de partenaire et les étapes que suit un client pour partager ses accès.</p>
        <div className="ligne">
          <LienBouton href="/mes-informations/acces">Partage des accès</LienBouton>
        </div>
      </section>
    </>
  )
}
