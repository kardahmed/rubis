// L'IA de Rubis (Claude) : la clé, l'adresse et les en-têtes, au même endroit pour ses quatre usages
// (les ordres et les questions de Nigrou, ses analyses, la lecture d'une source, la lecture d'un document photographié).
// La clé ne vit que dans les variables de l'hébergeur : jamais dans git, jamais dans la base.

// Ahmad a nommé sa variable ANTHROPIC_API_KEY_NIGROU chez Hostinger (16/12/2026) : les deux noms se lisent.
// Les blancs autour de la clé s'enlèvent : un retour à la ligne collé avec elle ferait refuser la demande.
export const cleIA = () => (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY_NIGROU || '').trim()
export const iaActive = () => Boolean(cleIA())

export const ADRESSE_IA = `${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`
// Version de l'API et forme des en-têtes : relues dans la documentation de l'API le 16/12/2026.
export const VERSION_IA = '2026-10-21'

// L'IA travaille seulement aux États-Unis (demandé le 01/01/2027) : c'est le pays déclaré à Meta. Le tarif compte 10 % de plus.
// Chaque demande porte ce réglage ; les modèles d'avant la génération 4.6 le refusent.
export const PAYS_IA = { inference_geo: 'us' } as const
export const TARIF_PAYS_IA = 1.1

// Une clé créée pour toute l'organisation doit nommer son espace de travail à chaque demande, sinon l'API répond 400.
// Son identifiant se pose alors dans ANTHROPIC_WORKSPACE_ID. Une clé créée pour un seul espace n'en a pas besoin.
export function entetesIA(cle: string): Record<string, string> {
  const espace = (process.env.ANTHROPIC_WORKSPACE_ID || '').trim()
  return { Authorization: `Bearer ${cle}`, 'anthropic-version': VERSION_IA, 'Content-Type': 'application/json', ...(espace ? { 'anthropic-workspace-id': espace } : {}) }
}

// Ce que l'IA a refusé, dit en clair. Le message d'origine suit entre parenthèses : il sert à comprendre un refus rare.
export function refusIA(statut: number, message: unknown, modele: string): string {
  const m = typeof message === 'string' ? message : ''
  const quoi = /not scoped to a workspace|anthropic-workspace-id/i.test(m)
    ? 'la clé vaut pour toute l’organisation, et il manque l’espace de travail. Crée une clé pour un seul espace de travail, ou ajoute son identifiant dans la variable ANTHROPIC_WORKSPACE_ID'
    : /credit balance/i.test(m)
      ? 'il n’y a plus de crédit sur le compte de l’IA'
      : statut === 401 || statut === 403
        ? 'la clé de l’IA est refusée'
        : statut === 429
          ? 'trop de demandes à la fois, ou la limite du compte de l’IA est atteinte. Réessaie dans une minute'
          : statut === 404
            ? `le modèle « ${modele} » n’existe pas pour cette clé`
            : statut === 529 || statut >= 500
              ? 'l’IA est surchargée ou en panne. Réessaie dans quelques minutes'
              : `réponse ${statut}`
  return `L’IA a refusé : ${quoi}.${m ? ` (${m.slice(0, 220)})` : ''}`
}
