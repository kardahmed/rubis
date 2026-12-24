import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { attribuerTiktokAuBudget, attribuerTiktokInterne, rattacherTiktokClient, retirerInterneTiktok, retirerRattachementTiktok } from '@/app/(app)/ads/actions'
import { Icone, Message, classeBouton } from '@/components/ui'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { listerAValider, listerClients, listerToutesCampagnes } from '@/lib/donnees'
import { lireCampagneTiktok } from '@/lib/donnees-campagnes-tiktok'
import { usd } from '@/lib/format'
import { enDollarsSiPossible } from '@/lib/meta-libelles'
import { createClient } from '@/lib/supabase/server'
import { objectifTiktok } from '@/lib/tiktok-libelles'

export const metadata: Metadata = { title: 'Attribuer la campagne' }

const RETOUR = '/media-buying?plateforme=tiktok'

// Attribuer une campagne créée directement chez TikTok (?tiktok=…), comme une campagne de Meta (maquette validée le 24/12/2026) :
// à un bon de commande ou une avance, à un client sans bon de commande, ou à moi (interne).
export default async function AttribuerTiktok({ searchParams }: { searchParams: Promise<{ tiktok?: string | string[]; erreur?: string | string[] }> }) {
  const { tiktok, erreur } = await searchParams
  if (typeof tiktok !== 'string' || !/^\d{1,32}$/.test(tiktok)) notFound()
  const supabase = await createClient()
  const [lue, { ouverts }, campagnes, clients, interne, rattache] = await Promise.all([
    lireCampagneTiktok(tiktok),
    listerAValider(),
    listerToutesCampagnes(),
    listerClients(),
    supabase.from('tiktok_internes').select('tiktok_campagne_id').eq('tiktok_campagne_id', tiktok).maybeSingle().then((r) => !!r.data),
    supabase.from('tiktok_clients').select('client_id').eq('tiktok_campagne_id', tiktok).maybeSingle().then((r) => (r.data as { client_id: string } | null)?.client_id ?? ''),
  ])
  if (!lue) notFound()
  const c = lue.campagne
  if (c.plan) {
    return (
      <>
        <h1>Attribuer la campagne</h1>
        <p className="sous">Elle est déjà attribuée à {c.plan.client_nom}, {c.plan.budget_nom}.</p>
        <div className="actions">
          <Link href={RETOUR} className={classeBouton()}>
            Fermer
          </Link>
        </div>
      </>
    )
  }
  const t = c.totaux
  const dollars = t ? (c.compte.devise === 'USD' ? t.depense : t.dollars) : 0
  const depense = t ? enDollarsSiPossible(t.depense, c.compte.devise, t.dollars) : null
  const nomClient = new Map(clients.map((x) => [x.id, x.nom]))
  const restes = ouverts
    .map((b) => {
      const { dollars: total } = calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct })
      const reparti = campagnes.filter((x) => x.budget.id === b.id).reduce((s, x) => s + x.budget_usd, 0)
      return { b, reste: Math.round((total - reparti) * 100) / 100, client: nomClient.get(b.client_id) ?? '' }
    })
    .filter((x) => x.client)
    .sort((a, b) => a.client.localeCompare(b.client, 'fr'))
  // Au centime du dessus, sans la poussière des nombres à virgule (839,92 ne devient pas 839,93).
  const minimum = Math.ceil(Math.round((dollars ?? 0) * 10000) / 100) / 100
  const sansBc = clients.filter((x) => x.budget_ads !== 'compte_client' && !ouverts.some((b) => b.client_id === x.id))
  const parNom = [...clients].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  return (
    <>
      <div>
        <h1>Attribuer la campagne</h1>
        <p className="sous" style={{ overflowWrap: 'anywhere' }}>
          {c.nom || 'Campagne sans nom'} · {objectifTiktok(c.objectif)} · {depense ? `${depense.dit} dépensés` : 'rien dépensé'}
        </p>
      </div>
      {typeof erreur === 'string' && erreur && <Message genre="erreur">{erreur}</Message>}
      {interne && (
        <form action={retirerInterneTiktok} className="ligne entre" style={{ gap: 12 }}>
          <input type="hidden" name="tiktok" value={tiktok} />
          <span className="sous">Attribuée à toi (interne) pour l’instant.</span>
          <button type="submit" className={classeBouton()}>
            Retirer
          </button>
        </form>
      )}
      {rattache && (
        <form action={retirerRattachementTiktok} className="ligne entre" style={{ gap: 12 }}>
          <input type="hidden" name="tiktok" value={tiktok} />
          <span className="sous">Rattachée à {nomClient.get(rattache) ?? 'un client'}, sans bon de commande.</span>
          <button type="submit" className={classeBouton()}>
            Retirer
          </button>
        </form>
      )}

      <form action={attribuerTiktokAuBudget} className="attribuer-choix">
        <input type="hidden" name="tiktok" value={tiktok} />
        <h2>À un bon de commande ou une avance</h2>
        <p className="petit">Elle entre dans son plan, déjà publiée ; son budget sort du reste à répartir. Rubis la renomme chez TikTok (Client_BC_date_TikTok_Objectif_n).</p>
        {restes.length === 0 ? (
          <p className="sous">Aucun bon de commande ouvert.</p>
        ) : (
          <>
            <label className="champ">
              <span>Bon de commande</span>
              <select name="budget_id" className="choix" required defaultValue="">
                <option value="" disabled>
                  Choisir
                </option>
                {restes.map(({ b, reste, client }) => (
                  <option key={b.id} value={b.id} disabled={reste < minimum || reste <= 0}>
                    {client} · {nomBudget(b)}
                    {b.genre === 'avance' ? ' (avance)' : ''} · reste {usd(reste)}
                  </option>
                ))}
              </select>
            </label>
            <label className="champ">
              <span>Budget réservé ($)</span>
              <input name="budget_usd" inputMode="decimal" required defaultValue={minimum > 0 ? String(minimum).replace('.', ',') : ''} />
            </label>
            {minimum > 0 && <p className="petit">Au moins {usd(minimum)}, ce qu’elle a déjà dépensé. Un bon de commande dont le reste ne suffit pas est grisé.</p>}
            <div className="actions">
              <button type="submit" className={classeBouton('principal')}>
                <Icone nom="coche" />
                Attribuer
              </button>
            </div>
          </>
        )}
      </form>

      <form action={rattacherTiktokClient} className="attribuer-choix">
        <input type="hidden" name="tiktok" value={tiktok} />
        <h2>À un client, sans bon de commande</h2>
        <label className="champ">
          <span>Client</span>
          <select name="client_id" className="choix" required defaultValue={rattache}>
            <option value="" disabled>
              Choisir
            </option>
            {parNom.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nom}
              </option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button type="submit" className={classeBouton()}>
            Rattacher
          </button>
        </div>
      </form>

      <details className="attribuer-choix">
        <summary className="fort" style={{ cursor: 'pointer' }}>
          Créer son bon de commande
        </summary>
        <p className="petit">Crée d’abord son bon de commande (ou son avance), puis reviens attribuer la campagne.</p>
        {sansBc.length === 0 ? (
          <p className="sous">Tous tes clients ont déjà un bon de commande ouvert.</p>
        ) : (
          <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
            {sansBc.map((x) => (
              <Link key={x.id} href={`/clients/${x.id}/budget`} className={classeBouton()}>
                {x.nom}
              </Link>
            ))}
          </div>
        )}
      </details>

      {!interne && (
        <form action={attribuerTiktokInterne} className="attribuer-choix">
          <input type="hidden" name="tiktok" value={tiktok} />
          <h2>À moi (interne)</h2>
          <p className="petit">Ta propre campagne : sa dépense est comptée, elle n’est jamais facturée.</p>
          <div className="actions">
            <button type="submit" className={classeBouton()}>
              Attribuer à moi
            </button>
          </div>
        </form>
      )}

      <div className="actions">
        <Link href={RETOUR} className={classeBouton()}>
          Annuler
        </Link>
      </div>
    </>
  )
}
