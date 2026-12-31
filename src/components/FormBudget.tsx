'use client'

import Link from 'next/link'
import { useActionState, useState, useTransition } from 'react'
import { accepterBudget, creerBudget, enregistrerCombinaison, refuserBudget } from '@/app/(app)/clients/actions'
import { calculerBudget, direNumeros, nomCombinaison, partDe } from '@/lib/budgets'
import { da, lireMontant, nombre, taux as ecrireTaux, usd } from '@/lib/format'
import type { Client, Combinaison } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, classeBouton } from './ui'

// « avec » : les autres factures payées du même devis (ses tranches) ; « ensemble » : le total de toutes.
type Facture = { id: string; numero: string; date: string; total: number; avec: { numero: string; total: number }[]; ensemble: number }
// « FAC 2026-005 et FAC 2026-006 » : la facture choisie et les autres factures de son devis, dans l'ordre des numéros.
const direFactures = (f: Facture) => direNumeros([f.numero, ...f.avec.map((x) => x.numero)].sort((a, b) => a.localeCompare(b, 'fr')))
type Props = {
  client: Pick<Client, 'id' | 'nom' | 'budget_ads'>
  // Budget payé d'avance : les factures payées de ce client qui n'ont pas encore ouvert de budget.
  factures: Facture[]
  combinaisons: Combinaison[]
  // Mes réglages du moment : ils se figent sur le budget à sa création.
  defauts: { taux: number | null; transaction: number }
  // Bon de commande créé par le client dans son espace : son budget est déjà fixé, j'y mets mes leviers pour l'accepter.
  aAccepter?: { id: string; numero: string; budget: number; date: string }
  // Depuis « Attribuer en lot » : le numéro du client, lu dans le nom de ses campagnes, et l'écran où revenir.
  numero?: string
  retour?: string
  // Depuis l'alerte « Budget ads à ouvrir » (30/12/2026) : la facture, le budget et la commission lus dans le devis.
  prerempli?: { facture: string; budget: number; commission: number | null }
}

// Nombre à virgule saisi (« 12,5 »), ou null s'il est vide ou illisible.
const lire = (v: string) => {
  const saisi = v.replace(/[\s  ]/g, '').replace(',', '.')
  const n = Number(saisi)
  return saisi && Number.isFinite(n) ? n : null
}

const Remarque = ({ children }: { children: string }) => (
  <p className="remarque">
    <Icone nom="info" taille={16} />
    <span>{children}</span>
  </p>
)

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div className="ligne entre">
    <span>{label}</span>
    <span className="fort" style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {valeur}
    </span>
  </div>
)

// Refuser un bon de commande créé par un client : toujours avec un motif.
function Refus({ id }: { id: string }) {
  const [etat, action, enCours] = useActionState(refuserBudget, {})
  return (
    <form action={action} className="pile">
      <input type="hidden" name="id" value={id} />
      <div className="trait" />
      <h2>Ou refuser</h2>
      <div className="champ">
        <label htmlFor="motif">Motif du refus</label>
        <textarea id="motif" name="motif" className="saisie" rows={2} maxLength={500} defaultValue={etat.valeurs?.motif ?? ''} required />
      </div>
      <Remarque>Si tu refuses, tu donnes un motif : le client le lit dans son espace.</Remarque>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <button type="submit" className={classeBouton()} disabled={enCours}>
          <Icone nom="croix" />
          Refuser
        </button>
      </div>
    </form>
  )
}

function Formulaire({ client, factures, combinaisons, defauts, aAccepter, numero, retour, prerempli }: Props) {
  const avance = !aAccepter && client.budget_ads === 'avance'
  const [etat, action, enCours] = useActionState(aAccepter ? accepterBudget : creerBudget, {})
  const [combos, setCombos] = useState(combinaisons)
  const [budget, setBudget] = useState(aAccepter ? nombre(aAccepter.budget) : prerempli ? nombre(prerempli.budget) : '')
  const [commission, setCommission] = useState(
    prerempli?.commission !== null && prerempli?.commission !== undefined ? ecrireTaux(prerempli.commission) : combinaisons[0] ? ecrireTaux(combinaisons[0].commission_pct) : '',
  )
  const [part, setPart] = useState(combinaisons[0] ? ecrireTaux(combinaisons[0].part_pct) : '')
  const [tauxDollar, setTauxDollar] = useState(defauts.taux ? ecrireTaux(defauts.taux) : '')
  const [transaction, setTransaction] = useState(ecrireTaux(defauts.transaction))
  const [factureId, setFactureId] = useState(prerempli && factures.some((f) => f.id === prerempli.facture) ? prerempli.facture : factures.length === 1 ? factures[0].id : '')
  const [note, setNote] = useState<{ genre: 'ok' | 'erreur'; texte: string } | null>(null)
  const [enregistre, lancer] = useTransition()

  const c = lire(commission)
  const p = lire(part)
  const t = lire(tauxDollar)
  const f = lire(transaction)
  const b = lireMontant(budget)
  const leviersBons = c !== null && c >= 0 && c <= 100 && p !== null && p > 0 && p <= 100
  const complet = leviersBons && b > 0 && t !== null && t > 0 && f !== null && f >= 0 && f <= 100
  const calcul = complet ? calculerBudget({ budget: b, commission_pct: c, part_pct: p, taux: t, transaction_pct: f }) : null
  const toutCompris = t !== null && t > 0 && f !== null && f >= 0 ? Math.round(t * (100 + f)) / 100 : null
  const choisie = combos.find((x) => x.commission_pct === c && x.part_pct === p)
  const facture = factures.find((x) => x.id === factureId)
  // Ce que les factures payées laissent hors du budget et de sa commission : les autres prestations. Négatif : c'est trop.
  const ecart = facture && calcul ? facture.ensemble - calcul.total : null
  const bloque = avance && factures.length === 0
  const vide = '—'

  function choisirCombinaison(id: string) {
    const combo = combos.find((x) => x.id === id)
    if (!combo) return
    setCommission(ecrireTaux(combo.commission_pct))
    setPart(ecrireTaux(combo.part_pct))
    setNote(null)
  }

  function garderCombinaison() {
    if (!leviersBons || c === null || p === null) return
    lancer(async () => {
      const r = await enregistrerCombinaison(c, p)
      if (r.combinaisons) setCombos(r.combinaisons)
      setNote(r.erreur ? { genre: 'erreur', texte: r.erreur } : { genre: 'ok', texte: 'Combinaison enregistrée.' })
    })
  }

  // La réserve : de combien les coûts peuvent monter avant d'entamer la commission.
  const reserve =
    p === null || p <= 0 || p >= 100
      ? null
      : p === 50
        ? 'Tes coûts peuvent doubler avant d’entamer ta commission : la part gardée sert de réserve.'
        : `Tes coûts peuvent monter de ${Math.round((100 / p - 1) * 100)} % avant d’entamer ta commission : la part gardée sert de réserve.`

  return (
    <>
      <div>
        <h1>{aAccepter ? 'Bon de commande à accepter' : avance ? 'Ajouter un budget payé d’avance' : 'Nouveau bon de commande'}</h1>
        <p className="sous">{aAccepter ? `${aAccepter.numero}, créé par ${client.nom} le ${aAccepter.date}.` : numero ? `N° ${numero}, pour ${client.nom}.` : `Pour ${client.nom}.`}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="client_id" value={client.id} />
        {aAccepter && <input type="hidden" name="id" value={aAccepter.id} />}
        {!aAccepter && numero && <input type="hidden" name="numero" value={numero} />}
        {!aAccepter && retour && <input type="hidden" name="retour" value={retour} />}
        {avance &&
          (bloque ? (
            <Message genre="erreur">
              Aucune facture payée à utiliser pour ce client. Crée sa facture d’avance, enregistre son paiement, puis reviens ici.
            </Message>
          ) : (
            <div className="rangee">
              <div className="champ">
                <label htmlFor="facture_id">Facture d’avance payée</label>
                <select id="facture_id" name="facture_id" className="choix" value={factureId} onChange={(e) => setFactureId(e.target.value)} required>
                  <option value="">Choisir une facture</option>
                  {factures.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.avec.length ? `${direFactures(x)} (même devis), ${da(x.ensemble)}, payées` : `${x.numero}, ${da(x.total)}, payée`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        {aAccepter ? (
          <Ligne label="Budget demandé par le client" valeur={da(aAccepter.budget)} />
        ) : (
          <div className="rangee">
            <Champ
              id="budget"
              label="Budget vendu au client"
              montant
              taille="moyen"
              droite
              unite="DA"
              inputMode="numeric"
              maxLength={14}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              required
            />
          </div>
        )}
        <div className="rangee">
          <Champ id="commission_pct" label="Commission" droite unite="%" inputMode="decimal" maxLength={6} value={commission} onChange={(e) => setCommission(e.target.value)} required />
          <Champ id="part_pct" label="Part dépensée en pub" droite unite="%" inputMode="decimal" maxLength={6} value={part} onChange={(e) => setPart(e.target.value)} required />
        </div>
        <div className="rangee">
          <Champ id="taux" label="Taux du dollar" droite unite="DA" inputMode="decimal" maxLength={10} value={tauxDollar} onChange={(e) => setTauxDollar(e.target.value)} required />
          <Champ
            id="transaction_pct"
            label="Frais de transaction"
            droite
            unite="%"
            inputMode="decimal"
            maxLength={6}
            value={transaction}
            onChange={(e) => setTransaction(e.target.value)}
            required
          />
        </div>
        <Ligne
          label={`Taux tout compris, figé pour ce ${avance ? 'budget' : 'bon de commande'}`}
          valeur={toutCompris ? `${ecrireTaux(toutCompris)} DA pour 1 $` : vide}
        />
        <div className="rangee" style={{ alignItems: 'flex-end' }}>
          {combos.length > 0 && (
            <div className="champ">
              <label htmlFor="combinaison">Combinaison enregistrée</label>
              <select id="combinaison" className="choix" value={choisie?.id ?? ''} onChange={(e) => choisirCombinaison(e.target.value)}>
                <option value="">Aucune</option>
                {combos.map((x) => (
                  <option key={x.id} value={x.id}>
                    {nomCombinaison(x)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button type="button" className={classeBouton()} onClick={garderCombinaison} disabled={!leviersBons || Boolean(choisie) || enregistre}>
            Enregistrer cette combinaison
          </button>
        </div>
        {note ? (
          <Message genre={note.genre}>{note.texte}</Message>
        ) : (
          <Remarque>
            {combos.length > 0
              ? 'Choisir une combinaison remplit la commission et la part dépensée en pub.'
              : 'Enregistre ta commission et ta part dépensée en pub : tu les retrouveras ici la prochaine fois.'}
          </Remarque>
        )}

        <div className="trait" />
        <h2>Prix client</h2>
        <Ligne label="Budget publicitaire" valeur={b > 0 ? da(b) : vide} />
        <Ligne label={c !== null ? `Commission ${ecrireTaux(c)} %` : 'Commission'} valeur={calcul ? da(calcul.commission) : vide} />
        <div className="encart">
          <span className="fort">Total</span>
          <span className="montant">{calcul ? da(calcul.total) : vide}</span>
        </div>
        {facture && ecart !== null && (
          <p className="remarque" style={{ fontWeight: 600, color: ecart >= 0 ? 'var(--vert)' : 'var(--sombre)' }}>
            <Icone nom={ecart >= 0 ? 'coche' : 'alerte'} taille={16} />
            <span>
              {ecart === 0
                ? facture.avec.length
                  ? `Égal aux factures ${direFactures(facture)}.`
                  : `Égal à la facture ${facture.numero}.`
                : `${facture.avec.length ? `Les factures ${direFactures(facture)} font` : `La facture ${facture.numero} est de`} ${da(facture.ensemble)} : ${
                    ecart > 0 ? `il reste ${da(ecart)} pour tes autres prestations` : `il y a ${da(-ecart)} de trop`
                  }.`}
            </span>
          </p>
        )}

        <div className="trait" />
        <h2>Pour toi seul</h2>
        <Ligne label="Vrai budget pub" valeur={calcul ? `${da(calcul.vrai)}, soit ${usd(calcul.dollars)}` : vide} />
        <Ligne label="Part gardée" valeur={calcul ? da(calcul.garde) : vide} />
        <Ligne label="Commission" valeur={calcul ? da(calcul.commission) : vide} />
        <div className="encart">
          <span className="fort">Ta marge prévue</span>
          <span className="montant">{calcul ? da(calcul.marge) : vide}</span>
        </div>
        {calcul && (
          <p className="petit">
            {partDe(calcul.marge, calcul.total)} du prix client. Le vrai budget pub en fait {partDe(calcul.vrai, calcul.total)}.
          </p>
        )}
        {reserve && <Remarque>{reserve}</Remarque>}
        {aAccepter ? (
          <Remarque>En acceptant, tu figes ton taux et tes leviers pour ce bon de commande : le budget du client s’ouvre.</Remarque>
        ) : avance ? (
          <>
            <Remarque>Tu ajoutes le budget après le paiement de la facture d’avance. Il s’ouvre tout de suite : le client n’a rien à accepter.</Remarque>
            <Remarque>Pas de bon de commande : le nom de chaque campagne commence par le numéro de cette facture.</Remarque>
            <Remarque>Le budget ne contient que le montant. Les campagnes se lient après, une par une, dans le plan média.</Remarque>
          </>
        ) : (
          <>
            <Remarque>Le bon de commande ne contient que le budget. Les campagnes se lient après, une par une, dans le plan média.</Remarque>
            <Remarque>Tu le crées directement : il est ouvert tout de suite, le client n’a rien à accepter.</Remarque>
          </>
        )}

        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={aAccepter ? '/a-valider' : `/clients/${client.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || bloque}>
            <Icone nom="coche" />
            {aAccepter ? 'Accepter le bon de commande' : avance ? 'Ajouter le budget' : 'Créer le bon de commande'}
          </button>
        </div>
      </form>
      {aAccepter && <Refus id={aAccepter.id} />}
    </>
  )
}

// Le formulaire repart de zéro après chaque création.
export function FormBudget(props: Props) {
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
