'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { seDeconnecter } from '@/app/(acces)/actions'
import { Icone, type NomIcone } from './ui'

type Entree = { href: string; label: string; court: string; icone: NomIcone }

// Les rubriques de l'espace d'un client (particulier ou entreprise).
export const RUBRIQUES_ESPACE: Entree[] = [
  { href: '/espace/ads', label: 'Ads', court: 'Ads', icone: 'megaphone' },
  { href: '/espace/devis', label: 'Devis et bons de commande', court: 'Devis', icone: 'devis' },
  { href: '/espace/informations', label: 'Informations et accès', court: 'Accès', icone: 'cadenas' },
]

const estActif = (chemin: string, href: string) => chemin === href || chemin.startsWith(`${href}/`)

export function MenuEspaceLiens({ chemin }: { chemin: string }) {
  return (
    <div className="groupes">
      <div className="groupe">
        {RUBRIQUES_ESPACE.map((e) => (
          <Link key={e.href} href={e.href} className="lien" aria-current={estActif(chemin, e.href) ? 'page' : undefined}>
            <span className="ic">
              <Icone nom={e.icone} taille={19} />
            </span>
            {e.label}
          </Link>
        ))}
      </div>
    </div>
  )
}

export function MenuEspaceActif() {
  return <MenuEspaceLiens chemin={usePathname()} />
}

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0].toUpperCase())
    .join('')

// Bas du menu : le client connecté, son agence dessous, et la déconnexion.
export function CompteEspace({ nom, agence }: { nom: string; agence: string }) {
  return (
    <div className="compte">
      <Link href="/espace/informations" className="compte-lien">
        <span className="avatar">{initiales(nom) || <Icone nom="personne" />}</span>
        <span className="compte-texte">
          <span className="nom">{nom || 'Mon espace'}</span>
          <span className="role">{agence ? `Espace client, ${agence}` : 'Espace client'}</span>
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

// Barre du haut : où l'on se trouve dans l'espace.
export function BarreHautEspace({ chemin = '' }: { chemin?: string }) {
  const rubrique = RUBRIQUES_ESPACE.find((e) => estActif(chemin, e.href))
  const dedans = rubrique && chemin !== rubrique.href
  return (
    <header className="barre-haut">
      <nav className="fil" aria-label="Fil d’Ariane">
        <Link href="/espace">Mon espace</Link>
        {rubrique && (
          <>
            <Icone nom="droite" taille={15} />
            {dedans ? <Link href={rubrique.href}>{rubrique.label}</Link> : <span aria-current="page">{rubrique.label}</span>}
          </>
        )}
        {dedans && (
          <>
            <Icone nom="droite" taille={15} />
            <span aria-current="page">Détail</span>
          </>
        )}
      </nav>
    </header>
  )
}

export function BarreHautEspaceActive() {
  return <BarreHautEspace chemin={usePathname()} />
}

// Sur téléphone : la barre du bas de l'espace, avec la déconnexion.
export function BarreBasEspace() {
  const chemin = usePathname()
  return (
    <nav className="barre-bas" aria-label="Menu">
      {RUBRIQUES_ESPACE.slice(0, 4).map((e) => (
        <Link key={e.href} href={e.href} aria-current={estActif(chemin, e.href) ? 'page' : undefined}>
          <Icone nom={e.icone} taille={22} />
          {e.court}
        </Link>
      ))}
      <form action={seDeconnecter} style={{ display: 'contents' }}>
        <button type="submit">
          <Icone nom="sortie" taille={22} />
          Quitter
        </button>
      </form>
    </nav>
  )
}
