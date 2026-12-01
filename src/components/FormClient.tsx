'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import type { ResultatScan } from '@/actions/scan'
import { enregistrerClient } from '@/app/(app)/clients/actions'
import type { ChampsClient } from '@/lib/lecture'
import type { Client, Groupe } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'
import { ZoneScan, type Joint } from './ZoneScan'

const CHAMPS = ['nom', 'nif', 'nis', 'rc', 'article_imposition', 'contact', 'adresse', 'telephone', 'email'] as const
type Cle = (typeof CHAMPS)[number]
const NOMS: Record<Cle, string> = {
  nom: 'raison sociale',
  nif: 'NIF',
  nis: 'NIS',
  rc: 'registre du commerce',
  article_imposition: 'article d’imposition',
  contact: 'contact',
  adresse: 'adresse',
  telephone: 'téléphone',
  email: 'e-mail',
}

// « Raison sociale, NIF et adresse remplis par le scan. »
function resume(lus: Cle[]) {
  if (!lus.length) return 'Aucun champ n’a pu être lu sur ce document. Remplis-les à la main.'
  const noms = lus.map((c) => NOMS[c])
  const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}` : noms[0]
  return `${liste[0].toUpperCase()}${liste.slice(1)} remplis par le scan. À vérifier avant d’enregistrer.`
}

type Props = { client?: Client; lecture?: boolean; groupes: Groupe[]; groupeInitial?: string }

function Formulaire({ client, lecture, groupes, groupeInitial }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerClient, {})
  const [groupe, setGroupe] = useState(
    etat.valeurs?.groupe ?? groupes.find((g) => g.id === (client?.groupe_id ?? groupeInitial))?.nom ?? '',
  )
  const [saisie, setSaisie] = useState<Record<Cle, string>>({
    nom: client?.nom ?? '',
    nif: client?.nif ?? '',
    nis: client?.nis ?? '',
    rc: client?.rc ?? '',
    article_imposition: client?.article_imposition ?? '',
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
        <Champ
          id="groupe"
          label="Groupe"
          taille="plein"
          maxLength={120}
          list="groupes-existants"
          autoComplete="off"
          placeholder="Laisse vide si la société est seule"
          value={groupe}
          onChange={(e) => setGroupe(e.target.value)}
        />
        <datalist id="groupes-existants">
          {groupes.map((g) => (
            <option key={g.id} value={g.nom} />
          ))}
        </datalist>
      </div>
      <p className="petit" style={{ marginTop: -8 }}>
        Choisis un groupe existant ou tape un nouveau nom pour le créer.
      </p>
      <div className="rangee">
        <Champ id="nif" label="NIF" maxLength={40} {...champ('nif')} />
        <Champ id="nis" label="NIS" maxLength={40} {...champ('nis')} />
      </div>
      <div className="rangee">
        <Champ id="rc" label="Registre du commerce" maxLength={60} {...champ('rc')} />
        <Champ id="article_imposition" label="Article d’imposition" maxLength={40} {...champ('article_imposition')} />
      </div>
      <div className="rangee">
        <Champ id="adresse" label="Adresse" maxLength={240} {...champ('adresse')} />
      </div>
      <div className="rangee">
        <Champ id="contact" label="Contact" maxLength={120} {...champ('contact')} />
        <Champ id="telephone" label="Téléphone" type="tel" placeholder="0550 00 00 00" maxLength={40} {...champ('telephone')} />
      </div>
      <Segment
        nom="mode_paiement"
        label="Mode de paiement sur ses factures"
        options={[
          ['', 'Tous les modes'],
          ['cheque', 'Chèque'],
          ['virement', 'Virement'],
          ['especes', 'Espèces'],
        ]}
        valeur={etat.valeurs?.mode_paiement ?? client?.mode_paiement ?? ''}
      />
      <div className="rangee">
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
export function FormClient(props: Props) {
  if (props.client) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
