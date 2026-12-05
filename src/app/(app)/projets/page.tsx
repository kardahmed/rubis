import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireProjets } from '@/lib/donnees-projets'
import { da, usd } from '@/lib/format'
import { avecSigne, bilanProjet } from '@/lib/projets'
import { eur } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Projets' }

// Projets : ce que chacun a fait rentrer, ce qu'il a coûté, et ce qu'il te rapporte (décisions du 05/12/2026).
export default async function Projets() {
  const { projets, rentrees, sorties, taux } = await lireProjets()
  const bilans = projets.map((p) => bilanProjet(p, rentrees, sorties, taux))
  return (
    <>
      <Entete
        titre="Projets"
        sous="Ce que chaque projet a fait rentrer, ce qu’il a coûté, et ce qu’il te rapporte."
        actions={
          <LienBouton href="/projets/nouveau" genre="principal" icone="plus">
            Nouveau projet
          </LienBouton>
        }
      />
      <div className="tableau bloc">
        <table style={{ minWidth: 760 }}>
          <thead>
            <tr>
              <th scope="col">Projet</th>
              <th scope="col" className="num">
                Rentré
              </th>
              <th scope="col" className="num">
                Sorti
              </th>
              <th scope="col" className="num">
                Ce qu’il te rapporte
              </th>
            </tr>
          </thead>
          <tbody>
            {bilans.map((b) => (
              <tr key={b.projet.id}>
                <td>
                  <Link href={`/projets/${b.projet.id}`} className="deux-lignes" style={{ color: 'inherit' }}>
                    <span className="fort">{b.projet.nom}</span>
                    <span className="petit">{b.projet.agence ? 'Ton premier projet' : `Créé le ${dateFr(b.projet.created_at.slice(0, 10))}`}</span>
                  </Link>
                </td>
                <td className="num">{b.rentre ? da(b.rentre) : <span className="sous">—</span>}</td>
                <td className="num">
                  <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                    <span>{b.sorti || !(b.dollars || b.euros) ? da(b.sorti) : <span className="sous">—</span>}</span>
                    {(b.dollars > 0 || b.euros > 0) && (
                      <span className="petit">{[b.dollars ? `dont ${usd(b.dollars)}${b.sansTaux ? ' (sans taux)' : ''}` : '', b.euros ? `${eur(b.euros)} non comptés` : ''].filter(Boolean).join(', ')}</span>
                    )}
                  </span>
                </td>
                <td className="num fort" style={b.resultat < 0 ? { color: 'var(--sombre)' } : undefined}>
                  {avecSigne(b.resultat)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>L’agence est ton premier projet : tes factures et tes sorties y vont d’office. Tu choisis un autre projet sur la facture (ses paiements suivent) ou sur la sortie.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>{taux ? `Les dollars sont comptés au taux de « Mes informations » : 1 $ = ${String(taux).replace('.', ',')} DA.` : 'Saisis le taux du dollar dans « Mes informations » pour compter la pub payée en dollars.'}</span>
      </p>
    </>
  )
}
