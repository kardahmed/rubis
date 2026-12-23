import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ComptesCoches } from '@/components/ComptesCoches'
import { Pastille } from '@/components/pastilles'
import { Entete, Message } from '@/components/ui'
import { nombre, usd } from '@/lib/format'
import { adminPret } from '@/lib/supabase/admin'
import { tiktokPret } from '@/lib/tiktok-cle'
import { lireLiaisonsTiktok, type ChoixTiktok, type GroupeLiaison, type LigneLiaison } from '@/lib/tiktok-liaison'
import { relierCampagnesTiktok } from './actions'

export const metadata: Metadata = { title: 'Relier les campagnes TikTok' }

const NB = ' '
const jm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
const periode = (l: LigneLiaison) => (l.debut && l.fin ? `du ${jm(l.debut)} au ${jm(l.fin)}` : l.debut ? `depuis le ${jm(l.debut)}` : '')
// Au-delà de quatre campagnes, le reste d'un budget se replie.
const VISIBLES = 4

function Ligne({ l, libres }: { l: LigneLiaison; libres: ChoixTiktok[] }) {
  return (
    <tr>
      <td className="case">
        {l.trouvee ? (
          <input type="checkbox" name="lier" value={`${l.id}:${l.trouvee.id}`} defaultChecked={l.memeDepense} aria-label={`Relier ${l.nom}`} />
        ) : (
          <span className="sous">—</span>
        )}
      </td>
      <td style={{ minWidth: 260 }}>
        <div className="deux-lignes">
          <span className="fort" style={{ overflowWrap: 'anywhere' }}>
            {l.nom}
          </span>
          <span className="sous petit">{[`N°${NB}${l.ordre}`, l.objectif, periode(l)].filter(Boolean).join(' · ')}</span>
        </div>
      </td>
      <td style={{ minWidth: 200 }}>
        {l.trouvee ? (
          <div className="deux-lignes">
            <span>Campagne {l.trouvee.id}</span>
            <span className="sous petit">{l.memeDepense ? 'même nom, même dépense' : `même nom, dépense de ${usd(l.trouvee.depense_usd)} chez TikTok`}</span>
          </div>
        ) : (
          <div className="pile" style={{ gap: 4 }}>
            <span className="sous petit">Pas de campagne de ce nom chez TikTok.</span>
            <label className="hors-ecran" htmlFor={`choix-${l.id}`}>
              Campagne chez TikTok pour {l.nom}
            </label>
            <select id={`choix-${l.id}`} name={`choix:${l.id}`} className="choix" defaultValue="" data-choix>
              <option value="">Choisir</option>
              {libres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom} ({usd(c.depense_usd)})
                </option>
              ))}
            </select>
          </div>
        )}
      </td>
      <td className="droite" style={{ whiteSpace: 'nowrap' }}>
        {usd(l.depense_usd)}
      </td>
      <td>
        {l.trouvee ? (
          <span>
            {nombre(l.trouvee.resultat.valeur)} {l.trouvee.resultat.nom}
            {l.change && <span className="sous">, au lieu de {nombre(l.resultat)}</span>}
          </span>
        ) : (
          <span className="sous">—</span>
        )}
      </td>
      <td>{l.trouvee && l.trouvee.autres.length ? l.trouvee.autres.join(' · ') : <span className="sous">—</span>}</td>
    </tr>
  )
}

function Tableau({ lignes, libres }: { lignes: LigneLiaison[]; libres: ChoixTiktok[] }) {
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: 980 }}>
        <thead>
          <tr>
            <th scope="col" className="case">
              <span className="hors-ecran">Cocher</span>
            </th>
            <th scope="col">Campagne entrée à la main</th>
            <th scope="col">Chez TikTok</th>
            <th scope="col" className="droite">
              Dépensé
            </th>
            <th scope="col">Résultat</th>
            <th scope="col">Arrive de TikTok</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <Ligne key={l.id} l={l} libres={libres} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Groupe({ g, libres }: { g: GroupeLiaison; libres: ChoixTiktok[] }) {
  const trouvees = g.lignes.filter((l) => l.trouvee).length
  const visibles = g.lignes.slice(0, VISIBLES)
  const reste = g.lignes.slice(VISIBLES)
  return (
    <div className="pile">
      <div className="ligne" style={{ alignItems: 'baseline', gap: 10 }}>
        <h3>{g.client || 'Client'}</h3>
        <span className="sous petit">
          {g.genre === 'avance' ? 'Avance' : 'Bon de commande'} {g.budget}, {trouvees > 1 ? `${trouvees} retrouvées` : trouvees === 1 ? '1 retrouvée' : 'aucune retrouvée'}
        </span>
      </div>
      <Tableau lignes={visibles} libres={libres} />
      {reste.length > 0 && (
        <details className="repli">
          <summary>
            <span className="fort">
              et {reste.length > 1 ? `${reste.length} autres campagnes` : 'une autre campagne'} {g.genre === 'avance' ? 'de la même avance' : 'du même bon de commande'}
            </span>
          </summary>
          <Tableau lignes={reste} libres={libres} />
        </details>
      )}
    </div>
  )
}

// Relier les campagnes TikTok entrées à la main (étape 2, maquette validée le 21/12/2026) : Rubis retrouve chez TikTok
// chaque campagne par son nom ; je vérifie, puis je relie tout d'un coup.
export default async function RelierTiktok({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const { etat } = await searchParams
  if (!tiktokPret() || !adminPret()) redirect('/mes-informations/tiktok?etat=cle')
  const lu = await lireLiaisonsTiktok().catch(() => null)
  if (!lu) redirect('/mes-informations/tiktok?etat=erreur')
  const { groupes, libres } = lu
  const lignes = groupes.flatMap((g) => g.lignes)
  const trouvees = lignes.filter((l) => l.trouvee).length
  const changes = lignes.filter((l) => l.change).length
  const cochees = lignes.filter((l) => l.memeDepense).length
  return (
    <>
      <Entete retour={{ href: '/mes-informations/tiktok', label: 'TikTok' }} titre="Relier les campagnes TikTok" sous="Rubis retrouve chez TikTok chaque campagne que tu as entrée à la main, par son nom. Tu vérifies, puis tu relies tout d’un coup." />
      {etat === 'rien' && <Message genre="erreur">Coche au moins une campagne, ou choisis-en une dans un menu.</Message>}
      {lignes.length === 0 ? (
        <p className="sous">Aucune campagne TikTok entrée à la main n’attend d’être reliée.</p>
      ) : (
        <form action={relierCampagnesTiktok} className="pile">
          <div className="ligne" style={{ gap: 8 }}>
            <Pastille genre="discret" icone="crayon">
              {lignes.length > 1 ? `${lignes.length} campagnes entrées à la main` : '1 campagne entrée à la main'}
            </Pastille>
            <Pastille genre={trouvees === lignes.length ? 'ok' : 'attention'} icone={trouvees === lignes.length ? 'coche' : 'alerte'}>
              {trouvees > 1 ? `${trouvees} retrouvées chez TikTok` : trouvees === 1 ? '1 retrouvée chez TikTok' : 'Aucune retrouvée chez TikTok'}
            </Pastille>
            {changes > 0 && (
              <Pastille genre="attention" icone="cycle">
                {changes > 1 ? `${changes} résultats changent` : '1 résultat change'}
              </Pastille>
            )}
          </div>
          {groupes.map((g) => (
            <Groupe key={g.budget_id} g={g} libres={libres} />
          ))}
          <div className="bloc" style={{ padding: 16 }}>
            <ComptesCoches depart={cochees} />
          </div>
          <p className="sous">
            Reliée, une campagne prend ses chiffres chez TikTok à chaque lecture : ils remplacent ceux entrés à la main, et ses cases vides se remplissent. Elle garde son budget et sa place dans le plan. Une
            campagne sans même nom chez TikTok garde un menu « Choisir » dans sa ligne ; une dépense qui ne colle pas laisse sa case décochée.
          </p>
        </form>
      )}
    </>
  )
}
