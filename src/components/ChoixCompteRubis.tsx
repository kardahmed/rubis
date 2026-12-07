'use client'

// Relier un compte pub de Meta à un de mes comptes pub de Rubis : le choix s'enregistre dès qu'il change.
export function ChoixCompteRubis({
  id,
  valeur,
  comptes,
  action,
}: {
  id: string
  valeur: string
  comptes: { id: string; label: string }[]
  action: (formData: FormData) => void | Promise<void>
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <label className="hors-ecran" htmlFor={`relie-${id}`}>
        Compte pub de Rubis relié
      </label>
      <select id={`relie-${id}`} key={valeur} name="compte_pub_id" className="choix" defaultValue={valeur} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        <option value="">Pas relié</option>
        {comptes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
    </form>
  )
}
