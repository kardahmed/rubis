'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { demanderAcces, noterRelance, type Demande } from '@/app/(app)/clients/acces-actions'
import { ELEMENTS } from '@/lib/acces-clients'
import { Icone, Message, classeBouton } from './ui'

type Props = {
  clients: { id: string; nom: string }[]
  client: { id: string; nom: string; email: string } | null
  // Les accès cochés au départ, « Plateforme/element », et les plateformes proposées.
  coches: string[]
  plateformes: string[]
  message: string
  whatsapp: string | null
  // Les plateformes dont mon numéro de partenaire manque dans « Mes informations ».
  manquent: string[]
  retour: string
}

// La fenêtre « Demander un accès » (maquette validée le 01/01/2027) : ce que je demande, mon message, et l'envoi.
export function DemanderAcces({ clients, client, coches, plateformes, message: depart, whatsapp, manquent, retour }: Props) {
  const router = useRouter()
  const [choix, setChoix] = useState(coches)
  const [message, setMessage] = useState(depart)
  const [erreur, setErreur] = useState('')
  const [fait, setFait] = useState('')
  const [lien, setLien] = useState('')
  const [enCours, demarrer] = useTransition()

  const demandeesSansNumero = manquent.filter((p) => choix.some((c) => c.startsWith(`${p}/`)))

  const envoyer = (canal: Demande['canal']) => {
    if (!client) return
    setErreur('')
    setFait('')
    // La fenêtre s'ouvre tout de suite, au clic, pour ne pas être bloquée ; WhatsApp s'y charge quand le lien est prêt.
    const fenetre = canal === 'whatsapp' ? window.open('about:blank', '_blank') : null
    demarrer(async () => {
      const r = await demanderAcces({ client: client.id, elements: choix, message, canal }).catch(() => ({ erreur: 'La demande n’a pas pu être enregistrée. Réessaie.' }))
      if ('erreur' in r) {
        fenetre?.close()
        return setErreur(r.erreur)
      }
      setLien(r.lien)
      if (canal === 'email') return setFait(`E-mail envoyé à ${r.envoye}.`)
      if (canal === 'whatsapp') {
        const cible = `${whatsapp}?text=${encodeURIComponent(`${message}\n${r.lien}`)}`
        if (fenetre) fenetre.location.href = cible
        else window.location.href = cible
        return
      }
      // Le navigateur peut laisser la copie en suspens (onglet en arrière-plan) : la fenêtre n'attend pas.
      const copie = await Promise.race([navigator.clipboard.writeText(r.lien).then(() => true, () => false), new Promise<boolean>((fin) => setTimeout(() => fin(false), 1500))])
      setFait(copie ? 'Lien copié.' : 'Lien prêt, à copier ci-dessous.')
    })
  }
  return (
    <>
      <div>
        <h1>Demander un accès</h1>
        {client && <p className="sous">{client.nom}</p>}
      </div>
      {!client ? (
        <div className="champ">
          <label htmlFor="client">Client</label>
          <select id="client" className="saisie" defaultValue="" onChange={(e) => e.target.value && router.replace(`/clients/demander-acces?client=${e.target.value}`)}>
            <option value="" disabled>
              Choisis un client
            </option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <>
          {demandeesSansNumero.length > 0 && <Message genre="erreur">{`Il manque ton numéro de partenaire ${demandeesSansNumero.join(' et ')} dans « Mes informations » : le client en a besoin.`}</Message>}
          <div className="acces-choix">
            {plateformes.map((p) => {
              const siens = ELEMENTS[p].map(([e]) => `${p}/${e}`)
              const on = siens.some((x) => choix.includes(x))
              return (
                <div key={p}>
                  <label className="interrupteur">
                    <span className="fort">{p}</span>
                    <input type="checkbox" role="switch" checked={on} onChange={() => setChoix(on ? choix.filter((x) => !siens.includes(x)) : [...choix, ...siens])} />
                  </label>
                  {on && siens.length > 1 && (
                    <div className="coches">
                      {ELEMENTS[p].map(([e, nom]) => (
                        <label key={e}>
                          <input type="checkbox" checked={choix.includes(`${p}/${e}`)} onChange={(x) => setChoix(x.target.checked ? [...choix, `${p}/${e}`] : choix.filter((y) => y !== `${p}/${e}`))} />
                          {nom}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <div className="champ">
            <label htmlFor="message">Message</label>
            <textarea id="message" className="saisie" rows={3} maxLength={1500} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          {lien && (
            <div className="champ">
              <label htmlFor="lien">Lien</label>
              <input id="lien" className="saisie" readOnly value={lien} onFocus={(e) => e.currentTarget.select()} />
            </div>
          )}
          {erreur && <Message genre="erreur">{erreur}</Message>}
          {fait && <Message genre="ok">{fait}</Message>}
        </>
      )}
      <div className="actions">
        <Link href={retour} data-retour="" className={classeBouton()}>
          {lien ? 'Fermer' : 'Annuler'}
        </Link>
        {client && (
          <>
            <button type="button" className={classeBouton()} disabled={enCours} onClick={() => envoyer('copie')}>
              <Icone nom="lien" />
              Copier le lien
            </button>
            {client.email && (
              <button type="button" className={classeBouton()} disabled={enCours} onClick={() => envoyer('email')} title={`À ${client.email}`}>
                <Icone nom="envoi" />
                Par e-mail
              </button>
            )}
            {whatsapp && (
              <button type="button" className={classeBouton('principal')} disabled={enCours} onClick={() => envoyer('whatsapp')}>
                <Icone nom="whatsapp" />
                Envoyer sur WhatsApp
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}

// « Relancer » : le message prêt dans WhatsApp, c'est moi qui l'envoie. Sans numéro dans sa fiche : la fenêtre du lien.
export function Relancer({ client, lien, principal, label = 'Relancer' }: { client: string; lien: string | null; principal?: boolean; label?: string }) {
  const classe = classeBouton(principal ? 'principal' : 'secondaire', principal ? '' : 'petit')
  return lien ? (
    <a href={lien} target="_blank" rel="noopener noreferrer" className={classe} onClick={() => void noterRelance(client)}>
      <Icone nom="envoi" taille={principal ? 18 : 15} />
      {label}
    </a>
  ) : (
    <Link href={`/clients/demander-acces?client=${client}`} className={classe}>
      <Icone nom="envoi" taille={principal ? 18 : 15} />
      {label}
    </Link>
  )
}
