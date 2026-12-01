import Link from 'next/link'
import { recadrerCheque } from '@/actions/scan'
import { encaisserCheque } from '@/app/(app)/factures/actions'
import { dateFr } from '@/lib/calculs'
import { da } from '@/lib/format'
import type { Paiement } from '@/lib/types'
import { Apercu } from './Apercu'
import { BoutonEnvoi } from './BoutonRecadrer'
import { Icone, classeBouton } from './ui'

// Suivi d'un chèque reçu : reçu, déposé à la banque, puis encaissé ou rejeté, avec ses pièces.
export function SuiviCheque({ p }: { p: Paiement }) {
  const rejete = p.cheque_statut === 'rejete'
  const rang = { recu: 0, depose: 1, encaisse: 2, rejete: 2 }[p.cheque_statut ?? 'recu']
  const etapes = ['Reçu', 'Déposé à la banque', rejete ? 'Rejeté' : 'Encaissé']
  const titre = ['Chèque', p.cheque_numero && `n° ${p.cheque_numero}`].filter(Boolean).join(' ') + (p.cheque_banque ? `, ${p.cheque_banque}` : '')
  const etat = rejete
    ? `Rejeté le ${dateFr(p.rejet_date ?? p.date)}${p.rejet_motif ? ` : ${p.rejet_motif.toLowerCase()}` : ''}`
    : p.cheque_statut === 'encaisse'
      ? `Encaissé${p.encaisse_date ? ` le ${dateFr(p.encaisse_date)}` : ''}`
      : p.cheque_statut === 'depose'
        ? `Déposé le ${dateFr(p.depot_date ?? p.date)}${p.depot_banque ? `, ${p.depot_banque}` : ''}`
        : `Reçu le ${dateFr(p.date)}`

  const pieces: [string, string, string][] = [
    p.justificatif ? ['Chèque scanné', `/justificatifs/${p.id}`, dateFr(p.date)] : null,
    p.depot_justificatif ? ['Bordereau de dépôt', `/justificatifs/${p.id}?piece=depot`, dateFr(p.depot_date ?? p.date)] : null,
    p.rejet_justificatif ? ['Avis de rejet', `/justificatifs/${p.id}?piece=rejet`, dateFr(p.rejet_date ?? p.date)] : null,
  ].filter((x): x is [string, string, string] => x !== null)

  return (
    <div className="suivi-cheque">
      <div className="ligne entre">
        <div className="deux-lignes">
          <span className="fort">{titre}</span>
          <span className="petit">{etat}</span>
        </div>
        <span className={rejete ? 'montant barre' : 'montant'}>{da(p.montant)}</span>
      </div>
      <ol className="etapes" aria-label="Étapes du chèque">
        {etapes.map((n, i) => {
          const fait = i < rang || (i === 2 && rang === 2)
          return (
            <li key={n} className={rejete && i === 2 ? 'rejete' : fait ? 'fait' : i === rang ? 'ici' : undefined} aria-current={i === rang ? 'step' : undefined}>
              {rejete && i === 2 ? <Icone nom="croix" taille={14} /> : fait ? <Icone nom="coche" taille={14} /> : null}
              {n}
            </li>
          )
        })}
      </ol>
      {(pieces.length > 0 || !p.justificatif) && (
        <div className="ligne">
          {pieces.map(([nom, href, quand]) => (
            <Apercu key={nom} src={href} nom={nom} quand={quand} />
          ))}
          {p.justificatif && (
            <form action={recadrerCheque}>
              <input type="hidden" name="id" value={p.id} />
              <BoutonEnvoi />
            </form>
          )}
          {!p.justificatif && (
            <Link href={`/paiements/${p.id}/justificatif`} className={classeBouton('secondaire', 'bas')}>
              <Icone nom="scan" />
              Scanner le chèque
            </Link>
          )}
        </div>
      )}
      {p.cheque_statut === 'recu' && (
        <div className="ligne">
          <Link href={`/paiements/${p.id}/depot`} className={classeBouton('principal')}>
            <Icone nom="coche" />
            Déposé à la banque
          </Link>
          <Link href={`/paiements/${p.id}/rejet`} className={classeBouton()}>
            <Icone nom="croix" />
            Chèque rejeté
          </Link>
        </div>
      )}
      {p.cheque_statut === 'depose' && (
        <form action={encaisserCheque} className="ligne">
          <input type="hidden" name="id" value={p.id} />
          <button type="submit" className={classeBouton('principal')}>
            <Icone nom="coche" />
            Chèque encaissé
          </button>
          <Link href={`/paiements/${p.id}/rejet`} className={classeBouton()}>
            <Icone nom="croix" />
            Chèque rejeté
          </Link>
        </form>
      )}
    </div>
  )
}
