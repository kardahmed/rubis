import type { ReactNode } from 'react'
import Link from 'next/link'
import { Logo } from '@/components/ui'
import { LOGOS, type NomLogo } from '@/lib/logos-outils'

// Connexion et mot de passe (maquette validée le 07/12/2026) : le formulaire sur fond blanc à gauche, et à droite un aperçu
// de l'espace client dans un cadre d'écran, avec les outils reliés. Un décor : des données d'exemple, jamais de vraies.
// Ce qu'un client voit seulement : ses campagnes, ses résultats, son budget en DA tout compris. Jamais de coût, de taux ni de marge.

function Marque({ nom, taille = 16 }: { nom: NomLogo; taille?: number }) {
  const l = LOGOS[nom]
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill={l.couleur} aria-hidden="true">
      <path d={l.forme} />
    </svg>
  )
}

const CAMPAGNES: { logo: NomLogo; nom: string; but: string; valeur: string }[] = [
  { logo: 'meta', nom: 'Meta Ads', but: 'Messages WhatsApp', valeur: '1 248' },
  { logo: 'googleads', nom: 'Google Ads', but: 'Recherche', valeur: '8 930' },
  { logo: 'tiktok', nom: 'TikTok Ads', but: 'Trafic site', valeur: '212 k' },
]
const RESULTATS = [
  { nom: 'Conversations', valeur: '1 248', part: 82 },
  { nom: 'Clics', valeur: '8 930', part: 64 },
  { nom: 'Personnes touchées', valeur: '212 400', part: 90 },
]
const OUTILS: { groupe: string; liste: { nom: string; logo?: NomLogo }[] }[] = [
  {
    groupe: 'Plateformes',
    liste: [
      { nom: 'Meta', logo: 'meta' },
      { nom: 'Google Ads', logo: 'googleads' },
      { nom: 'YouTube', logo: 'youtube' },
      { nom: 'TikTok', logo: 'tiktok' },
      { nom: 'Snapchat', logo: 'snapchat' },
    ],
  },
  {
    groupe: 'Sites',
    liste: [
      { nom: 'Shopify', logo: 'shopify' },
      { nom: 'WordPress', logo: 'wordpress' },
      { nom: 'WooCommerce', logo: 'woocommerce' },
    ],
  },
  { groupe: 'CRM', liste: [{ nom: 'GoHighLevel' }, { nom: 'HubSpot', logo: 'hubspot' }] },
]

function Apercu() {
  return (
    <div className="acces-vitrine" aria-hidden="true">
      <div className="vitrine-titre">
        <b>Tout votre suivi, au même endroit.</b>
        <span>Ce que vous retrouvez dans votre espace, mis à jour chaque jour.</span>
      </div>
      <div className="ecran">
        <div className="ecran-dedans">
          <div className="ecran-tete">
            <b>Votre espace</b>
            <span className="en-direct">
              <i />
              En direct
            </span>
            <span className="periode">30 derniers jours</span>
          </div>
          <div className="ecran-grille">
            <div className="ecran-col">
              <span className="ecran-sur">Campagnes</span>
              {CAMPAGNES.map((c) => (
                <div key={c.nom} className="ecran-carte campagne">
                  <span className="pastille-logo">
                    <Marque nom={c.logo} />
                  </span>
                  <span className="deux-lignes">
                    <b>{c.nom}</b>
                    <small>{c.but}</small>
                  </span>
                  <span className="resultat">
                    <small>Résultats</small>
                    <b>{c.valeur}</b>
                  </span>
                </div>
              ))}
            </div>
            <div className="ecran-col">
              <span className="ecran-sur">Résultats</span>
              {RESULTATS.map((r) => (
                <div key={r.nom} className="ecran-carte">
                  <span className="ligne-res">
                    <span>{r.nom}</span>
                    <b>{r.valeur}</b>
                  </span>
                  <span className="jauge">
                    <i style={{ width: `${r.part}%` }} />
                  </span>
                </div>
              ))}
            </div>
            <div className="ecran-col">
              <span className="ecran-sur">Budget</span>
              <div className="ecran-budget">
                <small>Budget utilisé</small>
                <b>62 000 DA</b>
                <small>sur 100 000 DA, bon de commande 2026-004</small>
              </div>
              <div className="ecran-carte">
                <b>Créatif validé</b>
                <small>Vidéo verticale, 0:15</small>
              </div>
              <div className="ecran-carte reglee">
                <b>Facture réglée</b>
                <small>FAC 2026-012</small>
              </div>
            </div>
          </div>
          <span className="ecran-note">Données illustratives</span>
        </div>
      </div>
      <div className="outils">
        <span className="ecran-sur">Relié à vos outils</span>
        <div className="outils-groupes">
          {OUTILS.map((g) => (
            <div key={g.groupe} className="outils-groupe">
              <span>{g.groupe}</span>
              {g.liste.map((o) => (
                <span key={o.nom} className="outil">
                  {o.logo && <Marque nom={o.logo} taille={15} />}
                  {o.nom}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function AccesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="acces">
      <main className="acces-panneau">
        <Logo grand href="/connexion" />
        <div className="acces-centre">{children}</div>
        <footer className="acces-pied">
          <span>Connexion sécurisée</span>
          <Link href="/confidentialite">Confidentialité</Link>
        </footer>
      </main>
      <Apercu />
    </div>
  )
}
