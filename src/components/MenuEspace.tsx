'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { seDeconnecter } from '@/app/(acces)/actions'
import { Icone, classeBouton, type NomIcone } from './ui'

type Entree = { href: string; label: string; court: string; icone: NomIcone }
export type TypeEspace = 'pro' | 'particulier' | 'agence'

// Les rubriques de l'espace, selon le type de client.
// Une agence a « Mes clients » à la place de « Ads » : ses campagnes sont celles de ses clients.
// « Mes demandes » est pour une entreprise : un particulier ne demande pas de campagne.
// L'équipe d'une agence (maquette validée le 27/12/2026) : son propriétaire a aussi « Équipe » ; un project manager (« membre »)
// a seulement ses clients, les services, leurs bons de commande et les informations.
const MES_CLIENTS: Entree = { href: '/espace/clients', label: 'Mes clients', court: 'Clients', icone: 'clients' }
const COMMUNES: Entree[] = [
  { href: '/espace/services', label: 'Services', court: 'Services', icone: 'services' },
  { href: '/espace/abonnements', label: 'Abonnements', court: 'Abonnements', icone: 'cycle' },
  { href: '/espace/devis', label: 'Devis et bons de commande', court: 'Devis', icone: 'devis' },
  { href: '/espace/factures', label: 'Factures et paiements', court: 'Factures', icone: 'facture' },
  { href: '/espace/informations', label: 'Informations et accès', court: 'Accès', icone: 'cadenas' },
]
// L'accueil « Mon espace » (maquette validée le 21/12/2026), en tête du menu, sauf pour une agence : elle arrive sur ses clients.
const ACCUEIL: Entree = { href: '/espace', label: 'Accueil', court: 'Accueil', icone: 'maison' }
export const rubriquesEspace = (type: TypeEspace = 'particulier', membre = false): Entree[] =>
  type === 'agence'
    ? membre
      ? [
          MES_CLIENTS,
          COMMUNES[0],
          { href: '/espace/devis', label: 'Bons de commande', court: 'Commandes', icone: 'devis' },
          COMMUNES[COMMUNES.length - 1],
        ]
      : [MES_CLIENTS, { href: '/espace/equipe', label: 'Équipe', court: 'Équipe', icone: 'personne' }, ...COMMUNES]
    : [
        ACCUEIL,
        // Ses projets (maquette validée le 18/12/2026) : en tête du menu, après l'accueil.
        { href: '/espace/projets', label: 'Projets', court: 'Projets', icone: 'dossier' },
        { href: '/espace/ads', label: 'Ads', court: 'Ads', icone: 'megaphone' },
        ...(type === 'pro' ? [{ href: '/espace/demandes', label: 'Mes demandes', court: 'Demandes', icone: 'envoi' } as Entree] : []),
        ...COMMUNES,
      ]

// L'accueil n'est actif que sur sa propre adresse : toutes les autres commencent par la sienne.
const estActif = (chemin: string, href: string, exact = false) => chemin === href || (!exact && chemin.startsWith(`${href}/`))
// « base » : la vue client de sa fiche (/apercu/<client>), où ses rubriques restent dans la vue.
const vers = (href: string, base?: string) => (base ? href.replace(/^\/espace/, base) : href)

export function MenuEspaceLiens({ chemin, type, base, membre }: { chemin: string; type?: TypeEspace; base?: string; membre?: boolean }) {
  return (
    <div className="groupes">
      <div className="groupe">
        {rubriquesEspace(type, membre).map((e) => (
          <Link key={e.href} href={vers(e.href, base)} className="lien" aria-current={estActif(chemin, vers(e.href, base), e.href === '/espace') ? 'page' : undefined}>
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

export function MenuEspaceActif({ type, base, membre }: { type?: TypeEspace; base?: string; membre?: boolean }) {
  return <MenuEspaceLiens chemin={usePathname()} type={type} base={base} membre={membre} />
}

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0].toUpperCase())
    .join('')

// Bas du menu : le client connecté, son agence dessous, et la déconnexion. Un espace de groupe : le groupe et ses sociétés (role).
export function CompteEspace({ nom, agence, base, role }: { nom: string; agence: string; base?: string; role?: string }) {
  return (
    <div className="compte">
      <Link href={vers('/espace/informations', base)} className="compte-lien">
        <span className="avatar">{initiales(nom) || <Icone nom="personne" />}</span>
        <span className="compte-texte">
          <span className="nom">{nom || 'Mon espace'}</span>
          <span className="role">{role ?? (agence ? `Espace client, ${agence}` : 'Espace client')}</span>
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

// Barre du haut : où l'on se trouve dans l'espace, la cloche de ses notifications (tous les clients, maquette validée le
// 21/12/2026) et « Écrire à l'agence » sur WhatsApp quand l'agence a un numéro.
export function BarreHautEspace({ chemin = '', type, nonLues = 0, base, whatsapp, membre }: { chemin?: string; type?: TypeEspace; nonLues?: number; base?: string; whatsapp?: string | null; membre?: boolean }) {
  const rubrique = rubriquesEspace(type, membre)
    .filter((e) => e.href !== '/espace')
    .find((e) => estActif(chemin, vers(e.href, base)))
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
      <div className="haut-espace">
        <Link
          href={vers('/espace/notifications', base)}
          className="btn-icone cloche"
          aria-label={nonLues ? `Notifications, ${nonLues} non lues` : 'Notifications'}
          aria-current={estActif(chemin, vers('/espace/notifications', base)) ? 'page' : undefined}
          title="Notifications"
        >
          <Icone nom="cloche" taille={20} />
          {nonLues > 0 && <span className="compteur-cloche">{nonLues > 99 ? '99+' : nonLues}</span>}
        </Link>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={classeBouton('secondaire', 'ecrire-agence')}>
            <Icone nom="whatsapp" />
            Écrire à l’agence
          </a>
        )}
      </div>
    </header>
  )
}

export function BarreHautEspaceActive({ type, nonLues, base, whatsapp, membre }: { type?: TypeEspace; nonLues?: number; base?: string; whatsapp?: string | null; membre?: boolean }) {
  return <BarreHautEspace chemin={usePathname()} type={type} nonLues={nonLues} base={base} whatsapp={whatsapp} membre={membre} />
}

// Sur téléphone : la barre du bas de l'espace, et « Plus » pour le reste, les notifications, WhatsApp et la déconnexion.
const PRINCIPALES = ['/espace', '/espace/ads', '/espace/clients', '/espace/devis', '/espace/factures']
const PRINCIPALES_AGENCE = ['/espace/clients', '/espace/devis', '/espace/factures', '/espace/informations']

export function BarreBasEspace({ type, nonLues = 0, whatsapp, membre }: { type?: TypeEspace; nonLues?: number; whatsapp?: string | null; membre?: boolean }) {
  const chemin = usePathname()
  const [ouvert, setOuvert] = useState(false)
  const rubriques = rubriquesEspace(type, membre)
  const liste = type === 'agence' ? PRINCIPALES_AGENCE : PRINCIPALES
  const principales = rubriques.filter((e) => liste.includes(e.href))
  const autres = rubriques.filter((e) => !liste.includes(e.href))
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
            <Link href="/espace/notifications" className="lien" aria-current={estActif(chemin, '/espace/notifications') ? 'page' : undefined} onClick={() => setOuvert(false)}>
              <Icone nom="cloche" taille={20} />
              {nonLues > 0 ? `Notifications (${nonLues})` : 'Notifications'}
            </Link>
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="lien" onClick={() => setOuvert(false)}>
                <Icone nom="whatsapp" taille={20} />
                Écrire à l’agence
              </a>
            )}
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
          <Link key={e.href} href={e.href} aria-current={estActif(chemin, e.href, e.href === '/espace') ? 'page' : undefined} onClick={() => setOuvert(false)}>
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
