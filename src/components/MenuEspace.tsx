'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { seDeconnecter } from '@/app/(acces)/actions'
import { Icone, type NomIcone } from './ui'

type Entree = { href: string; label: string; court: string; icone: NomIcone }
export type TypeEspace = 'pro' | 'particulier' | 'agence'

// Les rubriques de l'espace, selon le type de client.
// Une agence a « Mes clients » à la place de « Ads » : ses campagnes sont celles de ses clients.
// « Mes demandes » est pour une entreprise : un particulier ne demande pas de campagne.
const COMMUNES: Entree[] = [
  { href: '/espace/services', label: 'Services', court: 'Services', icone: 'services' },
  { href: '/espace/abonnements', label: 'Abonnements', court: 'Abonnements', icone: 'cycle' },
  { href: '/espace/devis', label: 'Devis et bons de commande', court: 'Devis', icone: 'devis' },
  { href: '/espace/factures', label: 'Factures et paiements', court: 'Factures', icone: 'facture' },
  { href: '/espace/informations', label: 'Informations et accès', court: 'Accès', icone: 'cadenas' },
]
export const rubriquesEspace = (type: TypeEspace = 'particulier'): Entree[] =>
  type === 'agence'
    ? [{ href: '/espace/clients', label: 'Mes clients', court: 'Clients', icone: 'clients' }, ...COMMUNES]
    : [
        // Ses projets (maquette validée le 18/12/2026) : en tête du menu.
        { href: '/espace/projets', label: 'Projets', court: 'Projets', icone: 'dossier' },
        { href: '/espace/ads', label: 'Ads', court: 'Ads', icone: 'megaphone' },
        ...(type === 'pro' ? [{ href: '/espace/demandes', label: 'Mes demandes', court: 'Demandes', icone: 'envoi' } as Entree] : []),
        ...COMMUNES,
      ]

const estActif = (chemin: string, href: string) => chemin === href || chemin.startsWith(`${href}/`)
// « base » : la vue client de sa fiche (/apercu/<client>), où ses rubriques restent dans la vue.
const vers = (href: string, base?: string) => (base ? href.replace(/^\/espace/, base) : href)

export function MenuEspaceLiens({ chemin, type, base }: { chemin: string; type?: TypeEspace; base?: string }) {
  return (
    <div className="groupes">
      <div className="groupe">
        {rubriquesEspace(type).map((e) => (
          <Link key={e.href} href={vers(e.href, base)} className="lien" aria-current={estActif(chemin, vers(e.href, base)) ? 'page' : undefined}>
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

export function MenuEspaceActif({ type, base }: { type?: TypeEspace; base?: string }) {
  return <MenuEspaceLiens chemin={usePathname()} type={type} base={base} />
}

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0].toUpperCase())
    .join('')

// Bas du menu : le client connecté, son agence dessous, et la déconnexion.
export function CompteEspace({ nom, agence, base }: { nom: string; agence: string; base?: string }) {
  return (
    <div className="compte">
      <Link href={vers('/espace/informations', base)} className="compte-lien">
        <span className="avatar">{initiales(nom) || <Icone nom="personne" />}</span>
        <span className="compte-texte">
          <span className="nom">{nom || 'Mon espace'}</span>
          <span className="role">{agence ? `Espace client, ${agence}` : 'Espace client'}</span>
        </span>
      </Link>
      {/* Dans la vue client, pas de déconnexion : c'est moi qui suis connecté. */}
      {!base && (
        <form action={seDeconnecter}>
          <button type="submit" className="btn-icone" aria-label="Déconnexion" title="Déconnexion">
            <Icone nom="sortie" taille={20} />
          </button>
        </form>
      )}
    </div>
  )
}

// Barre du haut : où l'on se trouve dans l'espace.
export function BarreHautEspace({ chemin = '', type, nonLues = 0, base }: { chemin?: string; type?: TypeEspace; nonLues?: number; base?: string }) {
  const rubrique = rubriquesEspace(type).find((e) => estActif(chemin, vers(e.href, base)))
  const dedans = rubrique && chemin !== vers(rubrique.href, base)
  return (
    <header className="barre-haut">
      <nav className="fil" aria-label="Fil d’Ariane">
        <Link href={vers('/espace', base)}>Mon espace</Link>
        {rubrique && (
          <>
            <Icone nom="droite" taille={15} />
            {dedans ? <Link href={vers(rubrique.href, base)}>{rubrique.label}</Link> : <span aria-current="page">{rubrique.label}</span>}
          </>
        )}
        {dedans && (
          <>
            <Icone nom="droite" taille={15} />
            <span aria-current="page">Détail</span>
          </>
        )}
      </nav>
      {type === 'agence' && (
        <Link href="/espace/notifications" className="btn-icone cloche" aria-label={nonLues ? `Notifications, ${nonLues} non lues` : 'Notifications'} title="Notifications">
          <Icone nom="cloche" taille={20} />
          {nonLues > 0 && <span className="compteur-cloche">{nonLues > 99 ? '99+' : nonLues}</span>}
        </Link>
      )}
    </header>
  )
}

export function BarreHautEspaceActive({ type, nonLues, base }: { type?: TypeEspace; nonLues?: number; base?: string }) {
  return <BarreHautEspace chemin={usePathname()} type={type} nonLues={nonLues} base={base} />
}

// Sur téléphone : la barre du bas de l'espace, et « Plus » pour le reste et la déconnexion.
const PRINCIPALES = ['/espace/ads', '/espace/clients', '/espace/devis', '/espace/factures', '/espace/informations']

export function BarreBasEspace({ type }: { type?: TypeEspace }) {
  const chemin = usePathname()
  const [ouvert, setOuvert] = useState(false)
  const rubriques = rubriquesEspace(type)
  const principales = rubriques.filter((e) => PRINCIPALES.includes(e.href))
  const autres = rubriques.filter((e) => !PRINCIPALES.includes(e.href))
  return (
    <>
      {ouvert && (
        <div className="feuille-plus" onClick={() => setOuvert(false)}>
          <div className="verre" role="dialog" aria-label="Plus" onClick={(e) => e.stopPropagation()}>
            {autres.map((e) => (
              <Link key={e.href} href={e.href} className="lien" aria-current={estActif(chemin, e.href) ? 'page' : undefined} onClick={() => setOuvert(false)}>
                <Icone nom={e.icone} taille={20} />
                {e.label}
              </Link>
            ))}
            <form action={seDeconnecter}>
              <button type="submit" className="lien">
                <Icone nom="sortie" taille={20} />
                Déconnexion
              </button>
            </form>
          </div>
        </div>
      )}
      <nav className="barre-bas" aria-label="Menu">
        {principales.map((e) => (
          <Link key={e.href} href={e.href} aria-current={estActif(chemin, e.href) ? 'page' : undefined} onClick={() => setOuvert(false)}>
            <Icone nom={e.icone} taille={22} />
            {e.court}
          </Link>
        ))}
        <button type="button" aria-expanded={ouvert} aria-current={autres.some((e) => estActif(chemin, e.href)) ? 'page' : undefined} onClick={() => setOuvert((o) => !o)}>
          <Icone nom="plus" taille={22} />
          Plus
        </button>
      </nav>
    </>
  )
}
