'use client'

// Ouvrir un budget Ads de la LLC (31/12/2026) : un bon de commande (il prend le numéro suivant de la série PO) ou un budget payé
// d'avance (rattaché à une facture payée du client). Les leviers se figent à l'ouverture.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { ouvrirBudgetLlc } from '@/app/(app)/llc/budgets/actions'
import { lireCentimes, lireDecimal, usd } from '@/lib/format'
import { commissionBudgetLlc, dollarsBudgetLlc, montantLlc, type ClientLlc } from '@/lib/llc'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, classeBouton } from './ui'

type Facture = { id: string; numero: string; total: number }
type Props = { client: ClientLlc; genre: 'bc' | 'avance'; factures: Facture[]; prochain: string; jour: string }

const virgule = (n: number) => String(n).replace('.', ',')
const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div className="ligne entre">
    <span>{label}</span>
    <span className="fort" style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {valeur}
    </span>
  </div>
)

function Formulaire({ client, genre, factures, prochain, jour }: Props) {
  const [etat, action, enCours] = useActionState(ouvrirBudgetLlc, {})
  const [factureId, setFactureId] = useState(factures.length === 1 ? factures[0].id : '')
  const [budget, setBudget] = useState('')
  const [commission, setCommission] = useState(virgule(client.marge_pct))
  const [part, setPart] = useState('')
  const [taux, setTaux] = useState('')
  const [transaction, setTransaction] = useState(virgule(client.frais_pct))
  const enDollars = client.devise === 'USD'
  const leviers = {
    budget: lireCentimes(budget),
    commission_pct: lireDecimal(commission, 0),
    part_pct: lireDecimal(part, 0),
    taux: enDollars ? 1 : lireDecimal(taux, 0, 1000),
    transaction_pct: lireDecimal(transaction, 0),
  }
  const complet = leviers.budget > 0 && leviers.part_pct > 0 && leviers.taux > 0
  const facture = factures.find((f) => f.id === factureId)
  const bloque = genre === 'avance' && factures.length === 0
  const retour = `/llc/clients/${client.id}?onglet=budgets`

  return (
    <>
      <div>
        <h1>{genre === 'avance' ? 'Budget payé d’avance' : 'Nouveau bon de commande'}</h1>
        <p className="sous">{genre === 'bc' ? `N° ${prochain}, pour ${client.nom}.` : `Pour ${client.nom}.`}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="client_id" value={client.id} />
        <input type="hidden" name="genre" value={genre} />
        {genre === 'avance' && (
          <div className="rangee">
            {bloque ? (
              <Message genre="erreur">Aucune facture payée de {client.nom} ne peut ouvrir de budget.</Message>
            ) : (
              <div className="champ plein">
                <label htmlFor="facture_id">Facture payée d’avance</label>
                <select id="facture_id" name="facture_id" className="choix" value={factureId} onChange={(e) => setFactureId(e.target.value)} required>
                  <option value="">Choisir une facture</option>
                  {factures.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.numero}, {montantLlc(f.total, client.devise)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
        <div className="rangee">
          <Champ id="date" label="Date" taille="court" type="date" defaultValue={etat.valeurs?.date ?? jour} required />
          <Champ id="budget" label={`Budget vendu (${enDollars ? '$' : '€'})`} taille="court" droite inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} required />
        </div>
        <div className="rangee">
          <Champ id="commission_pct" label="Commission (%)" taille="court" droite inputMode="decimal" value={commission} onChange={(e) => setCommission(e.target.value)} />
          <Champ id="part_pct" label="Part dépensée en pub (%)" taille="court" droite inputMode="decimal" value={part} onChange={(e) => setPart(e.target.value)} required />
        </div>
        <div className="rangee">
          {!enDollars && <Champ id="taux" label="Dollars pour 1 €" taille="court" droite inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} required />}
          <Champ id="transaction_pct" label="Frais de transaction (%)" taille="court" droite inputMode="decimal" value={transaction} onChange={(e) => setTransaction(e.target.value)} />
        </div>
        <div className="bloc pile" style={{ padding: '14px 18px', gap: 8 }}>
          <Ligne label="Budget vendu" valeur={complet ? montantLlc(leviers.budget, client.devise) : '—'} />
          <Ligne label="Commission" valeur={complet ? montantLlc(commissionBudgetLlc(leviers), client.devise) : '—'} />
          <Ligne label="Le client paie" valeur={complet ? montantLlc(Math.round((leviers.budget + commissionBudgetLlc(leviers)) * 100) / 100, client.devise) : '—'} />
          {facture && <Ligne label={`Facture ${facture.numero}`} valeur={montantLlc(facture.total, client.devise)} />}
          <Ligne label="Vrai budget pub" valeur={complet ? usd(dollarsBudgetLlc(leviers)) : '—'} />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || bloque || !complet}>
            <Icone nom="coche" />
            {genre === 'avance' ? 'Ouvrir le budget' : 'Créer le bon de commande'}
          </button>
        </div>
      </form>
    </>
  )
}

export function FormBudgetLlc(props: Props) {
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
