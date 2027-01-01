'use client'

// Les filtres du planning d'un groupe (maquettes validées le 31/12/2026) : projet, type. Un choix change l'adresse,
// la page se relit avec. Les projets sont ceux du groupe : plus de filtre par société (01/01/2027).
import { useRouter } from 'next/navigation'

export function FiltresPlanning({
  base,
  projets,
  types,
  projet,
  type,
}: {
  // L'adresse du planning avec sa vue, sans les filtres.
  base: string
  // Vide : la vue n'a ni projet ni type à filtrer (la vue Projets).
  projets: [id: string, nom: string][]
  types: [genre: string, nom: string][]
  projet: string
  type: string
}) {
  const router = useRouter()
  const aller = (p: string, t: string) => router.push(`${base}${p ? `&projet=${p}` : ''}${t ? `&type=${t}` : ''}`, { scroll: false })
  return (
    <>
      {types.length > 0 && (
        <>
          <select className="choix" style={{ width: 200 }} aria-label="Projet" value={projet} onChange={(e) => aller(e.target.value, type)}>
            <option value="">Tous les projets</option>
            {projets.map(([id, nom]) => (
              <option key={id} value={id}>
                {nom}
              </option>
            ))}
          </select>
          <select className="choix" style={{ width: 180 }} aria-label="Type" value={type} onChange={(e) => aller(projet, e.target.value)}>
            <option value="">Tous les types</option>
            {types.map(([genre, nom]) => (
              <option key={genre} value={genre}>
                {nom}
              </option>
            ))}
          </select>
        </>
      )}
    </>
  )
}
