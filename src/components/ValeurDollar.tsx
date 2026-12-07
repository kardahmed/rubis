'use client'

// Ce que vaut une unité de la devise d'un compte de Meta, en dollars : « 1 roupie = 0,012 $ ».
// La valeur s'enregistre quand on quitte la case ou qu'on appuie sur Entrée.
export function ValeurDollar({ id, unite, valeur, action }: { id: string; unite: string; valeur: string; action: (formData: FormData) => void | Promise<void> }) {
  return (
    <form action={action} className="ligne" style={{ gap: 6, flexWrap: 'nowrap', alignItems: 'center' }}>
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`valeur-${id}`} className="sous petit" style={{ whiteSpace: 'nowrap' }}>
        1 {unite} =
      </label>
      <input
        id={`valeur-${id}`}
        key={valeur}
        name="valeur"
        className="saisie"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={valeur}
        placeholder="ex. 0,012"
        style={{ width: 112, height: 36, padding: '0 10px' }}
        onBlur={(e) => {
          if (e.currentTarget.value.trim() !== valeur) e.currentTarget.form?.requestSubmit()
        }}
      />
      <span className="sous petit">$</span>
    </form>
  )
}
