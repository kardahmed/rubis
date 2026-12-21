// Les résumés de l'espace client (maquette validée le 21/12/2026) : le budget regardé, son nom pour le client, ses résultats
// en clair (« Vos résultats » en haut de la page Ads, et la tuile de l'accueil). Tout en chiffres de campagne, jamais de dollars.
import { PLATEFORMES } from './ads'
import { ligneCampagne } from './colonnes-client'
import { nomBudgetClient, type BudgetClient, type MesAds } from './espace-client'
import type { ProjetClient } from './espace-projets'

// Le budget que le client regarde : son budget en cours, sinon le dernier terminé.
export function budgetRegarde(budgets: BudgetClient[]): BudgetClient | undefined {
  return budgets.find((b) => b.etat === 'ouvert') ?? budgets.filter((b) => b.etat === 'termine').sort((a, b) => b.date.localeCompare(a.date))[0]
}

// Les budgets des tuiles : ceux en cours ; payé d'avance sans budget en cours, le dernier terminé (comme sa page Ads).
export function budgetsMontres(budgets: BudgetClient[], bc: boolean): BudgetClient[] {
  const ouverts = budgets.filter((b) => b.etat === 'ouvert')
  if (ouverts.length || bc) return ouverts
  return budgets
    .filter((b) => b.etat === 'termine')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 1)
}

// Le nom d'un budget pour le client : le projet qui lui est lié, ou à défaut celui du même devis (avec l'année du budget si son
// nom n'en a pas), sinon son numéro.
export function nomPourClient(b: BudgetClient, projets: Pick<ProjetClient, 'nom' | 'budget_id' | 'devis'>[]): string {
  const projet = projets.find((p) => p.budget_id === b.id) ?? (b.devis_numero ? projets.find((p) => p.devis === b.devis_numero) : undefined)
  if (!projet) return nomBudgetClient(b)
  return /\b\d{4}\b/.test(projet.nom) ? projet.nom : `${projet.nom} ${b.date.slice(0, 4)}`
}

// Les résultats d'un budget, en clair : ses campagnes lancées, regroupées par genre de résultat et par plateforme. Ce qui
// rapporte (appels, conversations, prospects, ventes…) d'abord, puis les personnes touchées, les vues, le reste. Quatre au plus.
const ACTIONS = ['appels', 'conversations', 'prospects', 'achats', 'ventes', 'conversions', 'installations', 'réponses', 'rappels', 'évènements', 'clics', 'visites du profil', 'vues de la page']
const rang = (unite: string) => (ACTIONS.includes(unite) ? 0 : unite === 'personnes touchées' ? 1 : unite.startsWith('vues') ? 2 : unite === 'interactions' ? 3 : 4)
const rangPlateforme = (p: string) => {
  const i = (PLATEFORMES as readonly string[]).indexOf(p)
  return i < 0 ? PLATEFORMES.length : i
}
export type ResultatResume = { valeur: number; label: string; note: string }
export function resultatsDuBudget(ads: MesAds, budget: Pick<BudgetClient, 'id'>): ResultatResume[] {
  const groupes = new Map<string, { unite: string; plateforme: string; total: number; n: number }>()
  for (const c of ads.campagnes) {
    if (c.budget_id !== budget.id || c.etat === 'alancer') continue
    const unite = ligneCampagne(c, ads.budgets).resultats
    const cle = `${unite}|${c.plateforme}`
    const g = groupes.get(cle) ?? { unite, plateforme: c.plateforme, total: 0, n: 0 }
    g.total += Number(c.resultat) || 0
    g.n += 1
    groupes.set(cle, g)
  }
  return [...groupes.values()]
    .filter((g) => g.total > 0 && g.unite !== 'résultats')
    .sort((a, b) => rang(a.unite) - rang(b.unite) || rangPlateforme(a.plateforme) - rangPlateforme(b.plateforme) || b.total - a.total)
    .slice(0, 4)
    .map((g) => ({ valeur: g.total, label: `${g.unite.charAt(0).toUpperCase()}${g.unite.slice(1)} sur ${g.plateforme}`, note: `${g.n} campagne${g.n > 1 ? 's' : ''}` }))
}
