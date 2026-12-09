// Catégories des sorties (validées le 09/12/2026) : projets clients, fonctionnement de l'agence, toi, Sadaka.
export type GroupeCategorie = 'client' | 'agence' | 'toi' | 'sadaka'

export const CATEGORIES: { groupe: GroupeCategorie; titre: string; liste: [string, string][] }[] = [
  {
    groupe: 'client',
    titre: 'Projets clients',
    liste: [
      ['pub', 'Pub (Meta, TikTok, Google…)'],
      ['production', 'Production'],
      ['deplacements', 'Déplacements'],
      ['hebergement', 'Hébergement'],
      ['repas', 'Repas et consommation'],
      ['tenue', 'Tenue et image'],
      ['sous_traitance', 'Sous-traitance'],
    ],
  },
  {
    groupe: 'agence',
    titre: 'Agence',
    liste: [
      ['local', 'Local'],
      ['studio', 'Studio et matériel'],
      ['logiciels', 'Logiciels et abonnements'],
      ['domaines', 'Domaines et e-mails'],
      ['internet', 'Internet et téléphone'],
      ['energie', 'Énergie'],
      ['frais_banque', 'Frais de banque'],
      ['frais_change', 'Frais de change'],
      ['formation', 'Formation'],
      ['impots', 'Impôts et cotisations'],
    ],
  },
  {
    groupe: 'toi',
    titre: 'Toi',
    liste: [
      ['pris_pour_moi', 'Pris pour moi'],
      ['famille', 'Famille'],
      ['proches', 'Proches'],
      ['vie_courante', 'Vie courante'],
    ],
  },
  { groupe: 'sadaka', titre: 'Sadaka', liste: [['sadaka', 'Sadaka']] },
]

export const CLES_CATEGORIES = CATEGORIES.flatMap((g) => g.liste.map(([k]) => k))
export const estCategorie = (v: unknown): v is string => typeof v === 'string' && CLES_CATEGORIES.includes(v)
export const nomCategorie = (k: string | null | undefined) => CATEGORIES.flatMap((g) => g.liste).find(([c]) => c === k)?.[1] ?? ''
export const groupeCategorie = (k: string | null | undefined) => CATEGORIES.find((g) => g.liste.some(([c]) => c === k))?.groupe ?? null
