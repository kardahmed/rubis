'use client'

// Le client d'une audience (ou d'une audience enregistrée à reprendre) : le choix s'enregistre dès qu'il change.
export function ChoixClientAudience({
  id,
  valeur,
  clients,
  action,
  vide = 'À rattacher',
  libelle = 'Client de cette audience',
}: {
  id: string
  valeur: string
  clients: { id: string; nom: string }[]
  action: (formData: FormData) => void | Promise<void>
  vide?: string
  libelle?: string
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <label className="hors-ecran" htmlFor={`client-${id}`}>
        {libelle}
      </label>
      <select id={`client-${id}`} key={valeur} name="client" className="choix" defaultValue={valeur} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        <option value="">{vide}</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nom}
          </option>
        ))}
      </select>
    </form>
  )
}
