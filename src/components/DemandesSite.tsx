'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState } from 'react'
import { enregistrerStatutDemande } from '@/app/(app)/demandes-site/actions'
import { Icone, Message, classeBouton } from './ui'

// Le choix du besoin, au-dessus de la liste : il filtre dès qu'on le change.
export function FiltreBesoin({ besoin, besoins, etat, q }: { besoin: string; besoins: string[]; etat: string; q: string }) {
  const router = useRouter()
  return (
    <select
      key={besoin}
      className="choix"
      aria-label="Besoin"
      style={{ width: 210 }}
      defaultValue={besoin}
      onChange={(e) => {
        const suite = new URLSearchParams({ ...(etat ? { etat } : {}), ...(q ? { q } : {}), ...(e.target.value ? { besoin: e.target.value } : {}) })
        router.push(`/demandes-site${suite.size ? `?${suite}` : ''}`)
      }}
    >
      <option value="">Tous les besoins</option>
      {besoins.map((b) => (
        <option key={b}>{b}</option>
      ))}
    </select>
  )
}

// Le bas de la fenêtre d'une demande : son statut, et la fiche client à créer (ou à ouvrir si elle existe).
export function FormStatutDemande({ id, etat, etats, clientId }: { id: string; etat: string; etats: { valeur: string; label: string }[]; clientId: string | null }) {
  const [retour, action, enCours] = useActionState(enregistrerStatutDemande, {})
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <div className="champ">
        <label htmlFor="etat">Statut</label>
        <select key={etat} id="etat" name="etat" className="choix" defaultValue={etat}>
          {etats.map((e) => (
            <option key={e.valeur} value={e.valeur}>
              {e.label}
            </option>
          ))}
        </select>
      </div>
      {retour.erreur && <Message genre="erreur">{retour.erreur}</Message>}
      <div className="actions">
        <Link href={clientId ? `/clients/${clientId}` : `/clients/nouveau?demande=${id}`} className={classeBouton()}>
          <Icone nom={clientId ? 'personne' : 'plus'} />
          {clientId ? 'Ouvrir la fiche client' : 'Créer le client'}
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="coche" />
          Enregistrer
        </button>
      </div>
    </form>
  )
}
