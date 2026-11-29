'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import type { ResultatScan } from '@/actions/scan'
import { enregistrerClient } from '@/app/(app)/clients/actions'
import type { ChampsClient } from '@/lib/lecture'
import type { Client } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'
import { ZoneScan, type Joint } from './ZoneScan'

const CHAMPS = ['nom', 'nif', 'contact', 'adresse', 'telephone', 'email'] as const
type Cle = (typeof CHAMPS)[number]
const NOMS: Record<Cle, string> = { nom: 'raison sociale', nif: 'NIF', contact: 'contact', adresse: 'adresse', telephone: 'téléphone', email: 'e-mail' }

// « Raison sociale, NIF et adresse remplis par le scan. »
function resume(lus: Cle[]) {
  if (!lus.length) return 'Aucun champ n’a pu être lu sur ce document. Remplis-les à la main.'
  const noms = lus.map((c) => NOMS[c])
  const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}` : noms[0]
  return `${liste[0].toUpperCase()}${liste.slice(1)} remplis par le scan. À vérifier avant d’enregistrer.`
}

function Formulaire({ client, lecture }: { client?: Client; lecture?: boolean }) {
  const [etat, action, enCours] = useActionState(enregistrerClient, {})
  const [saisie, setSaisie] = useState<Record<Cle, string>>({
    nom: client?.nom ?? '',
    nif: client?.nif ?? '',
    contact: client?.contact ?? '',
    adresse: client?.adresse ?? '',
    telephone: client?.telephone ?? '',
    email: client?.email ?? '',
  })
  const [joint, setJoint] = useState<Joint | null>(null)
  const [lus, setLus] = useState<Cle[]>([])

  const champ = (cle: Cle) => ({
    value: saisie[cle],
    scan: lus.includes(cle),
    onChange: (e: { target: { value: string } }) => {
      setSaisie((s) => ({ ...s, [cle]: e.target.value }))
      setLus((l) => l.filter((x) => x !== cle))
    },
  })

  function surScan(resultat: ResultatScan, nouveau: Joint) {
    const c = (resultat.champs ?? {}) as Partial<ChampsClient>
    const remplis = CHAMPS.filter((cle) => c[cle])
    setSaisie((s) => ({ ...s, ...Object.fromEntries(remplis.map((cle) => [cle, c[cle]])) }))
    setLus(remplis)
    setJoint(nouveau)
  }

  return (
    <form action={action}>
      {client && <input type="hidden" name="id" value={client.id} />}
      {lecture && (
        <ZoneScan
          genre="client"
          bouton="Scanner un document"
          document="Document"
          titre="Document scanné"
          texte={() => resume(lus)}
          remplacer="Scanner un autre document"
          joint={joint}
          surResultat={surScan}
        />
      )}
      <Segment
        nom="type"
        label="Type de client"
        options={[
          ['pro', 'Professionnel'],
          ['particulier', 'Particulier'],
        ]}
        valeur={etat.valeurs?.type ?? client?.type ?? 'pro'}
      />
      <div className="rangee">
        <Champ id="nom" label="Nom ou raison sociale" maxLength={160} required {...champ('nom')} />
      </div>
      <div className="rangee">
        <Champ id="nif" label="NIF" maxLength={40} {...champ('nif')} />
        <Champ id="contact" label="Contact" maxLength={120} {...champ('contact')} />
      </div>
      <div className="rangee">
        <Champ id="adresse" label="Adresse" maxLength={240} {...champ('adresse')} />
      </div>
      <div className="rangee">
        <Champ id="telephone" label="Téléphone" type="tel" placeholder="0550 00 00 00" maxLength={40} {...champ('telephone')} />
        <Champ id="email" label="E-mail" type="email" placeholder="nom@exemple.com" maxLength={160} {...champ('email')} />
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href={client ? `/clients/${client.id}` : '/clients'} className={classeBouton()}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="coche" />
          Enregistrer le client
        </button>
      </div>
    </form>
  )
}

// Nouveau client : le formulaire repart de zéro après chaque enregistrement.
// `lecture` : la lecture automatique est activée, le bouton « Scanner un document » s'affiche.
export function FormClient({ client, lecture }: { client?: Client; lecture?: boolean }) {
  if (client) return <Formulaire client={client} />
  return (
    <ANeuf>
      <Formulaire lecture={lecture} />
    </ANeuf>
  )
}
