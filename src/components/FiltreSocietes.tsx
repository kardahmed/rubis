import Link from 'next/link'
import type { SocieteEspace } from '@/lib/espace-client'

// Le filtre par société d'un espace de groupe (maquette validée le 21/12/2026), le même sur Devis, Abonnements, Ads et
// Factures : « Toutes », puis chaque société avec le nombre de ses documents. Chaque document se range sous la société à son
// nom. Rien pour un client sans groupe. Les autres choix de l'adresse (recherche, filtres des campagnes) restent.
export function FiltreSocietes({ societes, comptes, choisie, base, params = {} }: { societes: Pick<SocieteEspace, 'id' | 'nom'>[]; comptes: Record<string, number>; choisie: string | null; base: string; params?: Record<string, string | string[] | undefined> }) {
  if (societes.length < 2) return null
  const lien = (id: string | null) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (k !== 'societe' && typeof v === 'string' && v) q.set(k, v)
    if (id) q.set('societe', id)
    const s = q.toString()
    return s ? `${base}?${s}` : base
  }
  const total = societes.reduce((s, x) => s + (comptes[x.id] ?? 0), 0)
  return (
    <nav className="onglets controle" aria-label="Filtrer par société" style={{ alignSelf: 'flex-start' }}>
      <Link href={lien(null)} aria-current={choisie ? undefined : 'true'}>
        Toutes
        <span>{total}</span>
      </Link>
      {societes.map((s) => (
        <Link key={s.id} href={lien(s.id)} aria-current={choisie === s.id ? 'true' : undefined}>
          {s.nom}
          <span>{comptes[s.id] ?? 0}</span>
        </Link>
      ))}
    </nav>
  )
}

// La société choisie dans l'adresse (?societe=…) : une des sociétés de son groupe, sinon toutes.
export function societeChoisie(societes: Pick<SocieteEspace, 'id'>[], valeur: string | string[] | undefined): string | null {
  const v = Array.isArray(valeur) ? valeur[0] : valeur
  return v && societes.some((s) => s.id === v) ? v : null
}

// Combien de documents a chaque société.
export function compterParSociete<T>(liste: T[], societe: (x: T) => string | null | undefined): Record<string, number> {
  const comptes: Record<string, number> = {}
  for (const x of liste) {
    const id = societe(x)
    if (id) comptes[id] = (comptes[id] ?? 0) + 1
  }
  return comptes
}
