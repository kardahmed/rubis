import type { ReactNode } from 'react'
import { da } from '@/lib/format'
import { Icone, Logo } from '@/components/ui'

// Deux documents d'exemple posés sur le fond, à droite du panneau : un décor, pas des données.
function Decor() {
  return (
    <div className="decor" aria-hidden="true">
      <div className="bloc feuille un">
        <div className="tete">
          <b>Devis</b>
          <span className="fort petit chiffre">DEV 2026-021</span>
        </div>
        <div className="deux-lignes">
          <span className="petit">Client</span>
          <span className="fort">Atelier Nour</span>
        </div>
        <div>
          <div className="rang">
            <span>Site web vitrine</span>
            <span className="chiffre">{da(180000)}</span>
          </div>
          <div className="rang">
            <span>Gestion des campagnes Meta Ads</span>
            <span className="chiffre">{da(108000)}</span>
          </div>
        </div>
        <div className="total">
          <span>Total</span>
          <span className="chiffre">{da(288000)}</span>
        </div>
        <div className="rang petit" style={{ border: 0, padding: 0 }}>
          <span>Puis chaque année</span>
          <span className="chiffre">{da(34500)}</span>
        </div>
      </div>
      <div className="bloc feuille deux">
        <div className="tete">
          <b>Facture</b>
          <span className="fort petit chiffre">FAC 2026-012</span>
        </div>
        <div className="deux-lignes">
          <span className="petit">Client</span>
          <span className="fort">Pâtisserie Le Jasmin</span>
        </div>
        <div>
          <div className="rang">
            <span>Gestion des campagnes Meta Ads</span>
            <span className="chiffre">{da(60000)}</span>
          </div>
        </div>
        <div className="total">
          <span>Total</span>
          <span className="chiffre">{da(60000)}</span>
        </div>
        <div className="ligne entre">
          <span className="petit">Réglée le 03/11/2026</span>
          <span className="pastille" style={{ background: 'var(--vert-fond)', color: 'var(--vert)' }}>
            <Icone nom="coche" taille={14} />
            Payée
          </span>
        </div>
      </div>
    </div>
  )
}

// Connexion et mot de passe : panneau vitré à gauche, décor à droite.
export default function AccesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fond acces">
      <main className="verre acces-panneau">
        <Logo grand href="/connexion" />
        {children}
      </main>
      <Decor />
    </div>
  )
}
