// Trésorerie : la carte d'un compte (ses deux chiffres) et la liste des mouvements.
import Link from 'next/link'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { enDeviseCompte, NOMS_DEVISE, type EtatCompte, type LigneTresorerie } from '@/lib/tresorerie'
import { Pastille } from './pastilles'

// Une date de l'année en cours sans l'année (05/12), une autre avec.
const jour = (iso: string) => (iso.slice(0, 4) === aujourdhui().slice(0, 4) ? dateFr(iso).slice(0, 5) : dateFr(iso))

function Ligne({ label, valeur, note }: { label: string; valeur: string; note?: string }) {
  return (
    <div className="cle-valeur">
      <span>{label}</span>
      <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
        <span className="chiffre">{valeur}</span>
        {note && (
          <span className="petit" style={{ fontWeight: 400 }}>
            {note}
          </span>
        )}
      </span>
    </div>
  )
}

// La date du dernier solde recopié : « au 05/12 » ; s'il y a eu des mouvements depuis, « mis à jour le 05/12 »,
// ou « depuis le départ, le 05/12 » tant qu'il n'a jamais recopié son solde.
export const quandReleve = (e: EtatCompte) => (!e.depuis ? `au ${jour(e.releve)}` : e.auDepart ? `depuis le départ, le ${jour(e.releve)}` : `mis à jour le ${jour(e.releve)}`)

export function CarteCompte({ etat }: { etat: EtatCompte }) {
  const c = etat.compte
  const m = (n: number) => enDeviseCompte(n, c.devise)
  const liquide = c.genre === 'especes'
  return (
    <article className="bloc pile" style={{ padding: '20px 22px 10px', gap: 12 }}>
      <div className="ligne" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div className="deux-lignes">
          <span className="fort">{c.nom}</span>
          <span className="petit">{liquide ? 'Ton liquide, en DA' : [c.banque, NOMS_DEVISE[c.devise]].filter(Boolean).join(', ')}</span>
        </div>
        {c.principal && (
          <Pastille genre="neutre" icone="coche">
            Principal
          </Pastille>
        )}
      </div>
      <Ligne label="Argent du travail" valeur={m(etat.travail)} />
      <Ligne label={liquide ? 'Liquide compté' : 'Solde de la banque'} valeur={m(etat.banque)} note={liquide ? `le ${jour(etat.releve)}` : quandReleve(etat)} />
      <div className="trait" />
      <Ligne label="Ton argent à toi" valeur={m(etat.aToi)} />
      <div className="ligne" style={{ gap: 20, flexWrap: 'wrap' }}>
        <Link href={`/tresorerie/${c.id}`} className="lien-action">
          Voir le compte
        </Link>
        <Link href={`/tresorerie/${c.id}/solde`} className="lien-action">
          {liquide ? 'Compter mon liquide' : 'Mettre à jour le solde'}
        </Link>
      </div>
    </article>
  )
}

// Montant d'une ligne : une entrée en vert avec « + », une sortie avec « − », un passage d'un compte à l'autre sans signe.
export function MontantLigne({ l }: { l: LigneTresorerie }) {
  const m = enDeviseCompte(l.montant, l.devise)
  if (l.genre === 'achat' && l.recu !== null && l.deviseRecue)
    return (
      <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
        <span className="fort">{m}</span>
        <span className="petit">{enDeviseCompte(l.recu, l.deviseRecue)} reçus</span>
      </span>
    )
  if (l.sens === 'entree') return <span className="fort" style={{ color: 'var(--vert)' }}>+&nbsp;{m}</span>
  if (l.sens === 'sortie') return <span className="fort">−&nbsp;{m}</span>
  return <span className="fort">{m}</span>
}

export function TableMouvements({ lignes }: { lignes: LigneTresorerie[] }) {
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: 900 }}>
        <thead>
          <tr>
            <th scope="col" style={{ width: 72 }}>
              Date
            </th>
            <th scope="col">Mouvement</th>
            <th scope="col">De</th>
            <th scope="col">Vers</th>
            <th scope="col" className="num">
              Montant
            </th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{jour(l.date)}</td>
              <td>
                <div className="deux-lignes">
                  <span className="fort">{l.titre}</span>
                  {l.detail && <span className="petit">{l.detail}</span>}
                </div>
              </td>
              <td>{l.de || <span className="sous">—</span>}</td>
              <td>{l.vers || <span className="sous">—</span>}</td>
              <td className="num">
                <MontantLigne l={l} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
