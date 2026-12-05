'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import type { ResultatScan } from '@/actions/scan'
import { enregistrerPaiement } from '@/app/(app)/factures/actions'
import { tauxTimbre, timbre, type Taux } from '@/lib/calculs'
import { da, lireMontant, nombre, taux } from '@/lib/format'
import type { ChampsCheque } from '@/lib/lecture'
import { SCANNER } from '@/lib/modes'
import type { ModePaiement } from '@/lib/types'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'
import { ZoneScan, type Joint } from './ZoneScan'

type Props = {
  facture: { id: string; numero: string; client_nom: string; reste: number; mode_paiement?: ModePaiement | null }
  bareme: Taux
  jour: string
  // Trésorerie : les comptes en banque en DA où peut arriver un virement (le principal d'abord), et s'il suit sa trésorerie.
  comptes?: { id: string; nom: string; principal: boolean }[]
  tresorerie?: boolean
}

// Textes de la zone de scan selon le mode de paiement.
const SCANS = {
  cheque: {
    document: 'Chèque',
    titre: 'Chèque scanné',
    texte: (lu: boolean) => (lu ? 'Numéro, banque, montant et date remplis par le scan. L’image reste attachée au paiement.' : 'L’image reste attachée au paiement.'),
  },
  especes: { document: 'Reçu', titre: 'Reçu scanné', texte: () => 'L’image reste attachée au paiement.' },
  virement: { document: 'Avis', titre: 'Avis de virement joint', texte: () => 'Le document reste attaché au paiement.' },
} as const

// Fenêtre « Enregistrer un paiement » : virement, chèque ou espèces.
export function FormPaiement({ facture, bareme, jour, comptes = [], tresorerie = false }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerPaiement, {})
  const [mode, setMode] = useState<ModePaiement>(facture.mode_paiement ?? 'virement')
  const [montant, setMontant] = useState(nombre(facture.reste))
  const [date, setDate] = useState(jour)
  const [numero, setNumero] = useState('')
  const [banque, setBanque] = useState('')
  // Image jointe : son chemin dans le casier, son aperçu, et les champs que le scan a remplis.
  const [justificatif, setJustificatif] = useState('')
  const [joint, setJoint] = useState<Joint | null>(null)
  const [lus, setLus] = useState<string[]>([])
  // Le tireur lu sur le chèque, comparé au client de la facture.
  const [tireur, setTireur] = useState('')

  const m = lireMontant(montant)
  const droit = mode === 'especes' ? timbre(m, bareme) : 0
  const apres = facture.reste - m
  const saisir = (champ: string, poser: (v: string) => void) => (e: { target: { value: string } }) => {
    poser(e.target.value)
    setLus((l) => l.filter((x) => x !== champ))
  }

  function surScan(resultat: ResultatScan, nouveau: Joint) {
    if (resultat.chemin) setJustificatif(resultat.chemin)
    setJoint(nouveau)
    const c = resultat.champs as ChampsCheque | undefined
    setTireur(c?.tireur ?? '')
    if (!c) return setLus([])
    const remplis: string[] = []
    if (c.montant > 0) {
      setMontant(nombre(c.montant))
      remplis.push('montant')
    }
    if (c.date) {
      setDate(c.date)
      remplis.push('date')
    }
    if (c.numero) {
      setNumero(c.numero)
      remplis.push('cheque_numero')
    }
    if (c.banque) {
      setBanque(c.banque)
      remplis.push('cheque_banque')
    }
    setLus(remplis)
  }

  const simple = (t: string) =>
    t
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z0-9]/g, '')
  const autreTireur = tireur !== '' && !simple(tireur).includes(simple(facture.client_nom).replace(/^(SARL|EURL|SPA|SNC|ETS)/, ''))
  const scan = (
    <>
      <ZoneScan
        genre={mode === 'cheque' ? 'cheque' : 'piece'}
        {...SCANS[mode]}
        bouton={SCANNER[mode]}
        remplacer="Remplacer l’image"
        facultatif
        joint={joint}
        ancien={justificatif}
        surResultat={surScan}
      />
      {mode === 'cheque' && tireur && (
        <p className={autreTireur ? 'remarque attention' : 'remarque'}>
          <Icone nom={autreTireur ? 'alerte' : 'coche'} taille={16} />
          <span>
            Chèque émis par {tireur}
            {autreTireur ? `, pas par ${facture.client_nom} : vérifie qu’il s’agit du bon client.` : '.'}
          </span>
        </p>
      )}
    </>
  )

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Enregistrer un paiement</h1>
        <p className="sous">
          Facture {facture.numero}, {facture.client_nom}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="facture_id" value={facture.id} />
        <input type="hidden" name="justificatif" value={justificatif} />
        <div className="encart">
          <span className="fort">Reste à payer</span>
          <span className="montant">{da(facture.reste)}</span>
        </div>
        <Segment
          nom="mode"
          label="Mode de paiement"
          options={[
            ['virement', 'Virement'],
            ['cheque', 'Chèque'],
            ['especes', 'Espèces'],
          ]}
          valeur={mode}
          surChoix={(v) => setMode(v as ModePaiement)}
        />
        {mode === 'cheque' && scan}
        <div className="rangee">
          <Champ id="montant" label="Montant (DA)" droite inputMode="numeric" value={montant} onChange={saisir('montant', setMontant)} scan={lus.includes('montant')} required />
          <Champ
            id="date"
            label={mode === 'cheque' ? 'Date du chèque' : 'Date du paiement'}
            type="date"
            value={date}
            onChange={saisir('date', setDate)}
            scan={lus.includes('date')}
            required
          />
        </div>
        {mode === 'virement' && comptes.length > 0 && (
          <div className="rangee">
            <div className="champ">
              <label htmlFor="compte_id">Arrive sur</label>
              <select id="compte_id" name="compte_id" className="choix" defaultValue={(comptes.find((c) => c.principal) ?? comptes[0]).id}>
                {comptes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.principal ? `${c.nom} (principal)` : c.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {mode === 'cheque' && (
          <div className="rangee">
            <Champ id="cheque_numero" label="N° du chèque" value={numero} onChange={saisir('cheque_numero', setNumero)} scan={lus.includes('cheque_numero')} maxLength={40} />
            <Champ id="cheque_banque" label="Banque" value={banque} onChange={saisir('cheque_banque', setBanque)} scan={lus.includes('cheque_banque')} maxLength={120} />
          </div>
        )}
        {mode === 'especes' && (
          <>
            <div className="encart timbre">
              <div>
                <span>Montant du paiement</span>
                <span className="chiffre">{da(m)}</span>
              </div>
              <div>
                <span>Droit de timbre ({taux(tauxTimbre(m, bareme))}&nbsp;%)</span>
                <span className="chiffre">{da(droit)}</span>
              </div>
              <div className="trait" />
              <div className="fort">
                <span>À encaisser en espèces</span>
                <span className="chiffre">{da(m + droit)}</span>
              </div>
            </div>
            <p className="remarque">
              <Icone nom="coche" taille={16} />
              <span>Ce paiement en espèces est enregistré sur la facture et compté dans le chiffre d’affaires à déclarer.</span>
            </p>
          </>
        )}
        {m > 0 && m <= facture.reste && (
          <p className="note">{apres === 0 ? 'Après ce paiement, la facture sera payée en totalité.' : `Après ce paiement, il restera ${da(apres)} à payer.`}</p>
        )}
        {mode !== 'cheque' && scan}
        {tresorerie && (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>En espèces, le paiement va dans « Espèces en main ». Par chèque, tu choisis le compte quand tu notes le dépôt.</span>
          </p>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/factures/${facture.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer le paiement
          </button>
        </div>
      </form>
    </>
  )
}
