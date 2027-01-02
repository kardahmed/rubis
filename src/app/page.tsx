import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { LOGOS, type NomLogo } from '@/lib/logos-outils'

export const metadata: Metadata = {
  title: { absolute: 'Rubis' },
  description: 'Rubis gère les campagnes et les factures d’une agence de publicité.',
}

// La page publique de Rubis (maquette validée le 01/01/2027) : Google demande une page d'accueil qui présente l'application
// et donne le lien vers la confidentialité. Une personne déjà connectée ne la voit pas : src/proxy.ts l'envoie dans son espace.

function Marque({ nom }: { nom: NomLogo }) {
  const l = LOGOS[nom]
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill={l.couleur} aria-hidden="true">
      <path d={l.forme} />
    </svg>
  )
}

function Trait({ children }: { children: ReactNode }) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

const BLOCS: { icones: ReactNode; titre: string; texte: string }[] = [
  {
    icones: (
      <>
        <Marque nom="meta" />
        <Marque nom="tiktok" />
      </>
    ),
    titre: 'Campagnes Meta et TikTok',
    texte: 'Rubis lit les campagnes et les résultats des comptes que les clients confient à l’agence, et crée leurs publicités.',
  },
  {
    icones: <Marque nom="googleads" />,
    titre: 'Comptes Google Ads',
    texte: 'Avec l’accord du client, Rubis relie son compte Google Ads au compte administrateur de l’agence.',
  },
  {
    icones: (
      <Trait>
        <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2.5h8.5A1.5 1.5 0 0 1 21 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
      </Trait>
    ),
    titre: 'Fichiers Google Drive',
    texte: 'Rubis range les visuels publicitaires dans le Drive de l’agence, avec un dossier par client.',
  },
  {
    icones: (
      <Trait>
        <path d="M6 3.5h12v17l-2.5-1.6-2 1.6-1.5-1.6-1.5 1.6-2-1.6L6 20.5z" />
        <path d="M9.5 8.5h5M9.5 12h5" />
      </Trait>
    ),
    titre: 'Devis et factures',
    texte: 'Chaque client retrouve ses devis, ses bons de commande et ses factures dans son espace.',
  },
]

export default function PagePublique() {
  return (
    <div className="pr">
      <header className="pr-tete">
        <div className="pr-logo">
          <Image src="/logo-rubis.png" alt="" width={48} height={48} priority />
          Rubis
        </div>
      </header>
      <main className="pr-corps">
        <div className="pr-texte">
          <h1>Rubis gère les campagnes et les factures d’une agence de publicité.</h1>
          <p>C’est l’outil privé de Sensium X L.L.C. Ses clients y suivent leurs campagnes, valident leurs créatifs et retrouvent leurs documents.</p>
          <Link href="/connexion" className="btn principal pr-btn">
            Se connecter
          </Link>
        </div>
        <div className="pr-vue">
          {BLOCS.map((b) => (
            <section key={b.titre} className="pr-bloc">
              <div className="pr-ic">{b.icones}</div>
              <div>
                <h2>{b.titre}</h2>
                <p>{b.texte}</p>
              </div>
            </section>
          ))}
        </div>
      </main>
      <footer className="pr-pied">
        <span>Sensium X L.L.C.</span>
        <a href="mailto:contact@ahmatkard.com">contact@ahmatkard.com</a>
        <Link href="/confidentialite">Confidentialité</Link>
      </footer>
    </div>
  )
}
