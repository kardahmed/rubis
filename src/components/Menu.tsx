'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { seDeconnecter } from '@/app/(acces)/actions'
import { Icone, type NomIcone } from './ui'

const ENTREES: { href: string; label: string; icone: NomIcone }[] = [
  { href: '/tableau-de-bord', label: 'Tableau de bord', icone: 'tableau' },
  { href: '/devis', label: 'Devis', icone: 'devis' },
  { href: '/factures', label: 'Factures', icone: 'facture' },
  { href: '/clients', label: 'Clients', icone: 'clients' },
  { href: '/services', label: 'Services', icone: 'services' },
  { href: '/abonnements', label: 'Abonnements', icone: 'cycle' },
  { href: '/frais', label: 'Mes frais', icone: 'carte' },
  { href: '/fiscalite', label: 'Fiscalité', icone: 'banque' },
]

function Lien({ href, label, icone, chemin }: { href: string; label: string; icone: NomIcone; chemin: string }) {
  const actif = chemin === href || chemin.startsWith(`${href}/`)
  return (
    <Link href={href} className="lien" aria-current={actif ? 'page' : undefined}>
      <span className="ic">
        <Icone nom={icone} />
      </span>
      {label}
    </Link>
  )
}

// Lignes de 40 px, icônes Rouge Rubis. La ligne active passe sur blanc, en graisse 600.
export function MenuLiens({ chemin }: { chemin: string }) {
  return (
    <>
      <div className="liens">
        {ENTREES.map((e) => (
          <Lien key={e.href} {...e} chemin={chemin} />
        ))}
      </div>
      <div className="menu-bas">
        <Lien href="/mes-informations" label="Mes informations" icone="personne" chemin={chemin} />
        <form action={seDeconnecter}>
          <button type="submit" className="lien discret">
            <Icone nom="sortie" />
            Déconnexion
          </button>
        </form>
      </div>
    </>
  )
}

// Lit l'adresse de la page pour marquer la ligne active.
export function MenuActif() {
  const chemin = usePathname()
  // Sur téléphone, le menu est un bandeau qui défile : la ligne active est ramenée au milieu.
  useEffect(() => {
    const lien = document.querySelector<HTMLElement>('.menu .lien[aria-current="page"]')
    const menu = lien?.closest<HTMLElement>('.menu')
    if (lien && menu && menu.scrollWidth > menu.clientWidth) {
      menu.scrollTo({ left: lien.offsetLeft - (menu.clientWidth - lien.offsetWidth) / 2 })
    }
  }, [chemin])
  return <MenuLiens chemin={chemin} />
}
