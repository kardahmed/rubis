'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { seDeconnecter } from '@/app/(acces)/actions'
import { Icone, type NomIcone } from './ui'

type Entree = { href: string; label: string; icone: NomIcone }

const PRINCIPALES: Entree[] = [
  { href: '/tableau-de-bord', label: 'Accueil', icone: 'tableau' },
  { href: '/devis', label: 'Devis', icone: 'devis' },
  { href: '/factures', label: 'Factures', icone: 'facture' },
  { href: '/clients', label: 'Clients', icone: 'clients' },
]
const AUTRES: Entree[] = [
  { href: '/demandes-site', label: 'Demandes du site', icone: 'cloche' },
  { href: '/services', label: 'Services', icone: 'services' },
  { href: '/abonnements', label: 'Abonnements', icone: 'cycle' },
  { href: '/tresorerie', label: 'Trésorerie', icone: 'portefeuille' },
  { href: '/projets', label: 'Projets', icone: 'dossier' },
  { href: '/frais', label: 'Mes frais', icone: 'carte' },
  { href: '/prets', label: 'Prêts', icone: 'main' },
  { href: '/fiscalite', label: 'Fiscalité', icone: 'banque' },
  { href: '/mes-informations', label: 'Mes informations', icone: 'personne' },
]
// Côté LLC (partie 3, maquette du 05/12/2026) : ses rubriques, qui arrivent lot après lot.
const PRINCIPALES_LLC: Entree[] = [
  { href: '/llc/factures', label: 'Factures', icone: 'facture' },
  { href: '/llc/clients', label: 'Clients', icone: 'clients' },
  { href: '/llc/tresorerie', label: 'Trésorerie', icone: 'portefeuille' },
]
const AUTRES_LLC: Entree[] = [
  { href: '/llc/devis', label: 'Devis', icone: 'devis' },
  { href: '/llc/abonnements', label: 'Abonnements', icone: 'cycle' },
  { href: '/llc/projets', label: 'Projets', icone: 'dossier' },
  { href: '/llc/informations', label: 'Informations de la LLC', icone: 'personne' },
]
const actif = (chemin: string, href: string) => chemin === href || chemin.startsWith(`${href}/`)

// Sur téléphone : la barre du bas, et « Plus » pour le reste du menu, avec le choix de l'entreprise.
export function BarreBas() {
  const chemin = usePathname()
  const [ouvert, setOuvert] = useState(false)
  const llc = actif(chemin, '/llc')
  const principales = llc ? PRINCIPALES_LLC : PRINCIPALES
  const autres = llc ? AUTRES_LLC : AUTRES
  const dansPlus = autres.some((e) => actif(chemin, e.href))

  return (
    <>
      {ouvert && (
        <div className="feuille-plus" onClick={() => setOuvert(false)}>
          <div className="verre" role="dialog" aria-label="Plus" onClick={(e) => e.stopPropagation()}>
            <Link href={llc ? '/tableau-de-bord' : '/llc'} className="lien" onClick={() => setOuvert(false)}>
              <Icone nom="cycle" taille={20} />
              {llc ? 'Passer à l’auto-entreprise' : 'Passer à la LLC'}
            </Link>
            {autres.map((e) => (
              <Link key={e.href} href={e.href} className="lien" aria-current={actif(chemin, e.href) ? 'page' : undefined} onClick={() => setOuvert(false)}>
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
          <Link key={e.href} href={e.href} aria-current={actif(chemin, e.href) ? 'page' : undefined} onClick={() => setOuvert(false)}>
            <Icone nom={e.icone} taille={22} />
            {e.label}
          </Link>
        ))}
        <button type="button" aria-expanded={ouvert} aria-current={dansPlus ? 'page' : undefined} onClick={() => setOuvert((o) => !o)}>
          <Icone nom="plus" taille={22} />
          Plus
        </button>
      </nav>
    </>
  )
}
