'use client'

// Les filtres du planning d'un groupe (maquettes validées le 31/12/2026) : société, projet, type. Un choix change l'adresse,
// la page se relit avec. Changer de société retire un projet qui n'est pas à elle.
import { useRouter } from 'next/navigation'

export function FiltresPlanning({
  base,
  societes,
  projets,
  types,
  societe,
  projet,
  type,
}: {
  // L'adresse du planning avec sa vue, sans les filtres.
  base: string
  societes: [id: string, nom: string][]
  // Vide : la vue n'a ni projet ni type à filtrer (la vue Projets).
  projets: [id: string, nom: string, societe: string][]
  types: [genre: string, nom: string][]
  societe: string
  projet: string
  type: string
}) {
  const router = useRouter()
  const aller = (s: string, p: string, t: string) => router.push(`${base}${s ? `&societe=${s}` : ''}${p ? `&projet=${p}` : ''}${t ? `&type=${t}` : ''}`, { scroll: false })
  const siens = societe ? projets.filter(([, , s]) => s === societe) : projets
  return (
    <>
      {societes.length > 1 && (
        <select
          className="choix"
          style={{ width: 240 }}
          aria-label="Société"
          value={societe}
          onChange={(e) => {
            const s = e.target.value
            aller(s, !s || projets.some(([id, , de]) => id === projet && de === s) ? projet : '', type)
          }}
        >
          <option value="">Toutes les sociétés</option>
          {societes.map(([id, nom]) => (
            <option key={id} value={id}>
              {nom}
            </option>
          ))}
        </select>
      )}
      {types.length > 0 && (
        <>
          <select className="choix" style={{ width: 200 }} aria-label="Projet" value={projet} onChange={(e) => aller(societe, e.target.value, type)}>
            <option value="">Tous les projets</option>
            {siens.map(([id, nom]) => (
              <option key={id} value={id}>
                {nom}
              </option>
            ))}
          </select>
          <select className="choix" style={{ width: 180 }} aria-label="Type" value={type} onChange={(e) => aller(societe, projet, e.target.value)}>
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
