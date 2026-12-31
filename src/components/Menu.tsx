'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { seDeconnecter } from '@/app/(acces)/actions'
import { Icone, type NomIcone } from './ui'

type Entree = { href: string; label: string; icone: NomIcone }

// Le tableau de bord seul en tête, puis les rubriques rangées par famille.
const GROUPES: { titre?: string; entrees: Entree[] }[] = [
  {
    entrees: [
      { href: '/tableau-de-bord', label: 'Tableau de bord', icone: 'tableau' },
      // Le planning des projets de tous les clients (maquettes validées le 18/12/2026).
      { href: '/planning', label: 'Planning', icone: 'planning' },
    ],
  },
  {
    titre: 'Ventes',
    entrees: [
      // Les demandes des formulaires d'ahmatkard.com (maquette validée le 27/12/2026).
      { href: '/demandes-site', label: 'Demandes du site', icone: 'cloche' },
      { href: '/devis', label: 'Devis', icone: 'devis' },
      { href: '/factures', label: 'Factures', icone: 'facture' },
      { href: '/clients', label: 'Clients', icone: 'clients' },
      { href: '/services', label: 'Services', icone: 'services' },
      { href: '/abonnements', label: 'Abonnements', icone: 'cycle' },
    ],
  },
  {
    titre: 'Ads',
    entrees: [
      { href: '/media-planning', label: 'Media planning', icone: 'calendrier' },
      { href: '/media-buying', label: 'Media buying', icone: 'megaphone' },
      { href: '/creatifs', label: 'Créatifs', icone: 'image' },
      { href: '/a-valider', label: 'À valider', icone: 'coche' },
      { href: '/nigrou', label: 'Nigrou', icone: 'bulle' },
    ],
  },
  {
    titre: 'Finances',
    entrees: [
      { href: '/tresorerie', label: 'Trésorerie', icone: 'portefeuille' },
      { href: '/projets', label: 'Projets', icone: 'dossier' },
      { href: '/frais', label: 'Mes frais', icone: 'carte' },
      { href: '/prets', label: 'Prêts', icone: 'main' },
      { href: '/fiscalite', label: 'Fiscalité', icone: 'banque' },
    ],
  },
]

// Le menu de la LLC (partie 3, maquette du 05/12/2026) : ses rubriques arrivent lot après lot.
const GROUPES_LLC: { titre?: string; entrees: Entree[] }[] = [
  {
    titre: 'Ventes',
    entrees: [
      { href: '/llc/devis', label: 'Devis', icone: 'devis' },
      { href: '/llc/factures', label: 'Factures', icone: 'facture' },
      { href: '/llc/abonnements', label: 'Abonnements', icone: 'cycle' },
      { href: '/llc/clients', label: 'Clients', icone: 'clients' },
    ],
  },
  {
    titre: 'Finances',
    entrees: [
      { href: '/llc/tresorerie', label: 'Trésorerie', icone: 'portefeuille' },
      { href: '/llc/projets', label: 'Projets', icone: 'dossier' },
    ],
  },
]

const estActif = (chemin: string, href: string) => chemin === href || chemin.startsWith(`${href}/`)
// Les pages de la LLC sont sous /llc : le menu, le haut de la page et le bas du menu suivent l'entreprise choisie.
export const estLlc = (chemin: string) => estActif(chemin, '/llc')

// Le choix de l'entreprise, en haut du menu : « Auto-entreprise » ou « LLC ».
function ChoixEntreprise({ chemin }: { chemin: string }) {
  const llc = estLlc(chemin)
  return (
    <nav className="bascule controle" aria-label="Entreprise">
      <Link href="/tableau-de-bord" aria-current={llc ? undefined : 'true'}>
        Auto-entreprise
      </Link>
      <Link href="/llc" aria-current={llc ? 'true' : undefined}>
        LLC
      </Link>
    </nav>
  )
}

function Lien({ href, label, icone, chemin, nombre }: Entree & { chemin: string; nombre?: number }) {
  return (
    <Link href={href} className="lien" aria-current={estActif(chemin, href) ? 'page' : undefined}>
      <span className="ic">
        <Icone nom={icone} taille={19} />
      </span>
      {label}
      {Boolean(nombre) && <span className="pastille" aria-label={`${nombre} en attente`}>{nombre}</span>}
    </Link>
  )
}

// Lignes de 42 px, icônes Rouge Rubis. La ligne active est une carte blanche, en graisse 650.
// « À valider » porte le nombre d'envois qui attendent ma réponse.
// « Media planning » porte les demandes reçues, « Media buying » les brouillons à publier.
export type Compteurs = { attente?: number; demandes?: number; brouillons?: number; site?: number }
const compteurDe = (href: string, c: Compteurs) => (href === '/demandes-site' ? c.site : href === '/a-valider' ? c.attente : href === '/media-planning' ? c.demandes : href === '/media-buying' ? c.brouillons : undefined)

export function MenuLiens({ chemin, attente = 0, demandes = 0, brouillons = 0, site = 0 }: { chemin: string } & Compteurs) {
  return (
    <>
    <ChoixEntreprise chemin={chemin} />
    <div className="groupes">
      {(estLlc(chemin) ? GROUPES_LLC : GROUPES).map((g) => (
        <div key={g.titre ?? 'accueil'} className="groupe" role={g.titre ? 'group' : undefined} aria-label={g.titre}>
          {g.titre && (
            <div className="groupe-titre" aria-hidden="true">
              {g.titre}
            </div>
          )}
          {g.entrees.map((e) => (
            <Lien key={e.href} {...e} chemin={chemin} nombre={compteurDe(e.href, { attente, demandes, brouillons, site })} />
          ))}
        </div>
      ))}
    </div>
    </>
  )
}

// Lit l'adresse de la page pour marquer la ligne active.
export function MenuActif(compteurs: Compteurs) {
  const chemin = usePathname()
  // Sur téléphone, le menu est un bandeau qui défile : la ligne active est ramenée au milieu.
  useEffect(() => {
    const lien = document.querySelector<HTMLElement>('.menu .lien[aria-current="page"]')
    const menu = lien?.closest<HTMLElement>('.menu')
    if (lien && menu && menu.scrollWidth > menu.clientWidth) {
      menu.scrollTo({ left: lien.offsetLeft - (menu.clientWidth - lien.offsetWidth) / 2 })
    }
  }, [chemin])
  return <MenuLiens chemin={chemin} {...compteurs} />
}

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0].toUpperCase())
    .join('')

// Bas du menu : la personne connectée (vers « Mes informations ») et la déconnexion.
// Côté LLC : la LLC (vers ses informations).
export function Compte({ nom, logo, chemin = '', nomLlc = '' }: { nom: string; logo: boolean; chemin?: string; nomLlc?: string }) {
  if (estLlc(chemin)) {
    return (
      <div className="compte">
        <Link href="/llc/informations" className="compte-lien" aria-current={estActif(chemin, '/llc/informations') ? 'page' : undefined}>
          <span className="avatar">{initiales(nomLlc) || <Icone nom="personne" />}</span>
          <span className="compte-texte">
            <span className="nom">{nomLlc || 'Ma LLC'}</span>
            <span className="role">Informations</span>
          </span>
        </Link>
        <form action={seDeconnecter}>
          <button type="submit" className="btn-icone" aria-label="Déconnexion" title="Déconnexion">
            <Icone nom="sortie" taille={20} />
          </button>
        </form>
      </div>
    )
  }
  return (
    <div className="compte">
      <Link href="/mes-informations" className="compte-lien" aria-current={estActif(chemin, '/mes-informations') ? 'page' : undefined}>
        <span className="avatar">
          {logo ? (
            // Le logo vient du casier privé : il passe par la route de l'application, pas par l'optimiseur d'images.
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/mes-informations/logo" alt="" />
          ) : (
            initiales(nom) || <Icone nom="personne" />
          )}
        </span>
        <span className="compte-texte">
          <span className="nom">{nom || 'Mon compte'}</span>
          <span className="role">Mes informations</span>
        </span>
      </Link>
      <form action={seDeconnecter}>
        <button type="submit" className="btn-icone" aria-label="Déconnexion" title="Déconnexion">
          <Icone nom="sortie" taille={20} />
        </button>
      </form>
    </div>
  )
}

export function CompteActif({ nom, logo, nomLlc }: { nom: string; logo: boolean; nomLlc: string }) {
  return <Compte nom={nom} logo={logo} chemin={usePathname()} nomLlc={nomLlc} />
}

const RUBRIQUES: Record<string, string> = {
  'tableau-de-bord': 'Tableau de bord',
  'demandes-site': 'Demandes du site',
  devis: 'Devis',
  factures: 'Factures',
  clients: 'Clients',
  services: 'Services',
  abonnements: 'Abonnements',
  tresorerie: 'Trésorerie',
  projets: 'Projets',
  frais: 'Mes frais',
  prets: 'Prêts',
  fiscalite: 'Fiscalité',
  'mes-informations': 'Mes informations',
  campagnes: 'Toutes les campagnes',
  'a-valider': 'À valider',
  demandes: 'Demandes de campagne',
  'media-planning': 'Media planning',
  'media-buying': 'Media buying',
  nigrou: 'Nigrou',
  creatifs: 'Créatifs',
}

const RUBRIQUES_LLC: Record<string, string> = {
  factures: 'Factures',
  clients: 'Clients',
  tresorerie: 'Trésorerie',
  projets: 'Projets',
  informations: 'Informations de la LLC',
}

// Barre du haut : où l'on se trouve (Rubis, la rubrique, puis la page), et l'accès aux réglages.
// Côté LLC, le fil commence par « LLC » et la roue mène aux informations de la LLC.
export function BarreHaut({ chemin = '' }: { chemin?: string }) {
  const morceaux = chemin.split('/').filter(Boolean)
  const llc = morceaux[0] === 'llc'
  const [un, deux] = llc ? morceaux.slice(1) : morceaux
  const base = llc ? '/llc' : ''
  const rubrique = un ? (llc ? RUBRIQUES_LLC : RUBRIQUES)[un] : undefined
  const suite = !deux ? null : deux === 'nouveau' ? 'Nouveau' : deux === 'nouvelle' ? 'Nouvelle' : deux === 'releve' ? 'Relevé bancaire' : deux === 'groupe' ? 'Groupe' : un === 'mes-informations' && deux === 'meta' ? 'Meta' : un === 'campagnes' && deux === 'meta' ? 'Campagne sur Meta' : un === 'campagnes' && deux === 'envoyer' ? 'Envoyer à Meta' : un === 'campagnes' && deux === 'envoyer-tiktok' ? 'Envoyer à TikTok' : un === 'campagnes' && deux === 'tiktok' ? 'Campagne sur TikTok' : un === 'media-buying' && deux === 'attribuer' ? 'Attribuer' : un === 'mes-informations' && deux === 'meta' ? 'Meta' : un === 'nigrou' && deux === 'analyses' ? 'Analyses' : un === 'nigrou' && deux === 'connaissances' ? 'Connaissances' : 'Détail'
  const infos = llc ? 'Informations de la LLC' : 'Mes informations'
  return (
    <header className="barre-haut">
      <nav className="fil" aria-label="Fil d’Ariane">
        <Link href={llc ? '/llc' : '/tableau-de-bord'}>{llc ? 'LLC' : 'Rubis'}</Link>
        {rubrique && (
          <>
            <Icone nom="droite" taille={15} />
            {suite ? <Link href={`${base}/${un}`}>{rubrique}</Link> : <span aria-current="page">{rubrique}</span>}
          </>
        )}
        {rubrique && suite && (
          <>
            <Icone nom="droite" taille={15} />
            <span aria-current="page">{suite}</span>
          </>
        )}
      </nav>
      <Link href={llc ? '/llc/informations' : '/mes-informations'} className="btn-icone" aria-label={infos} title={infos}>
        <Icone nom="reglages" taille={20} />
      </Link>
    </header>
  )
}

export function BarreHautActive() {
  return <BarreHaut chemin={usePathname()} />
}
