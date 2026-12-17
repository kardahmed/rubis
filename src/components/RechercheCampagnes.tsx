'use client'

import { useRouter } from 'next/navigation'
import { Icone } from './ui'

// La recherche du tableau des campagnes d'un client (maquette validée le 17/12/2026). Elle garde les filtres en place
// et ne fait pas remonter la page : le tableau est plus bas que le haut de l'écran.
export function RechercheCampagnes({ base, q, garde }: { base: string; q: string; garde: [string, string][] }) {
  const router = useRouter()
  return (
    <form
      action={base}
      className="buying-recherche"
      onSubmit={(e) => {
        e.preventDefault()
        const p = new URLSearchParams(garde)
        const cherche = String(new FormData(e.currentTarget).get('q') ?? '').trim()
        if (cherche) p.set('q', cherche)
        const suite = p.toString()
        router.push(`${base}${suite ? `?${suite}` : ''}`, { scroll: false })
      }}
    >
      {garde.map(([cle, valeur]) => (
        <input key={cle} type="hidden" name={cle} value={valeur} />
      ))}
      <Icone nom="recherche" />
      <input key={q} type="search" name="q" defaultValue={q} maxLength={120} placeholder="Rechercher par campagne, facture, devis ou bon de commande" aria-label="Rechercher" />
    </form>
  )
}
