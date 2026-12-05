import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { classeBouton } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireMonEspace, lirePlanBC, lirePlansAgence } from '@/lib/espace-client'
import { da } from '@/lib/format'
import { ETATS_PLAN, totalPlan } from '@/lib/plan-agence'

export const metadata: Metadata = { title: 'Reprendre un plan existant' }

// L'agence reprend un de ses plans (pour ce client ou un autre) comme point de départ : ses campagnes remplacent celles de l'écran,
// sans les dates. Rien n'est gardé tant qu'elle n'a pas enregistré le brouillon.
export default async function ReprendrePlan({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget } = await params
  const [espace, ctx, plans] = await Promise.all([lireMonEspace(), lirePlanBC(budget), lirePlansAgence()])
  if (!espace || espace.client.type !== 'agence' || !ctx || ctx.client.id !== id) notFound()
  const autres = plans.filter((p) => p.budget_id !== budget && p.campagnes.length > 0)
  const retour = `/espace/clients/${id}/plan/${budget}`
  return (
    <>
      <div>
        <h1>Reprendre un plan existant</h1>
        <p className="sous">Ses campagnes remplacent celles de votre plan, sans les dates. Rien n’est gardé avant « Enregistrer le brouillon ».</p>
      </div>
      {autres.length === 0 ? (
        <p className="sous">Vous n’avez pas encore d’autre plan à reprendre.</p>
      ) : (
        <ul className="pile" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 8 }}>
          {autres.map((p) => (
            <li key={p.id} className="ligne entre bloc" style={{ padding: '12px 14px', flexWrap: 'nowrap' }}>
              <div className="deux-lignes" style={{ minWidth: 0 }}>
                <span className="fort">
                  {p.client}, {p.bc ?? 'bon de commande'}
                </span>
                <span className="petit">
                  {p.campagnes.length} campagne{p.campagnes.length > 1 ? 's' : ''}, {da(totalPlan(p.campagnes))}. {ETATS_PLAN[p.etat]}, créé le {dateFr(p.cree_le)}.
                </span>
              </div>
              <Link href={`${retour}?depuis=${p.id}`} className={classeBouton()} style={{ whiteSpace: 'nowrap' }}>
                Reprendre
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <Link href={retour} className={classeBouton()}>
          Annuler
        </Link>
      </div>
    </>
  )
}
