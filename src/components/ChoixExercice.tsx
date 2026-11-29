'use client'

import { useRouter } from 'next/navigation'
import { Icone } from './ui'

// Choix de l'exercice affiché : une capsule en verre qui ouvre la liste des années.
export function ChoixExercice({ exercice, exercices }: { exercice: number; exercices: number[] }) {
  const router = useRouter()
  return (
    <label className="btn controle choix-exercice">
      <Icone nom="calendrier" />
      <span className="hors-ecran">Exercice affiché</span>
      <select key={exercice} defaultValue={exercice} onChange={(e) => router.push(`/fiscalite?exercice=${e.target.value}`)}>
        {exercices.map((a) => (
          <option key={a} value={a}>
            Exercice {a}
          </option>
        ))}
      </select>
    </label>
  )
}
