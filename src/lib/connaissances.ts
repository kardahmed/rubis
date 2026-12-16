// Nigrou analyste, lot 3 (maquette validée le 16/12/2026) : ce que Nigrou sait des plateformes et des comptes d'Ahmad.
// Ce fichier ne lit rien : les mots, et ce que Nigrou reçoit quand il analyse.

export type Preuve = 'officiel' | 'observe' | 'toi'
export type EtatConnaissance = 'valider' | 'validee' | 'refusee' | 'perimee'
export type Connaissance = {
  id: string
  plateforme: string
  titre: string
  phrase: string
  preuve: Preuve
  etat: EtatConnaissance
  source_nom: string
  source_date: string
  source_url: string
  dit: string
  change: string
  ne_dit_pas: string
  contre_nom: string
  contre_url: string
  usage: string
  origine: string
  rang: number
  cree_le: string
  decidee_le: string | null
}
export const CHAMPS_CONNAISSANCE = 'id,plateforme,titre,phrase,preuve,etat,source_nom,source_date,source_url,dit,change,ne_dit_pas,contre_nom,contre_url,usage,origine,rang,cree_le,decidee_le'

// Le nom de chaque preuve, ce qu'elle veut dire, et la classe de sa pastille.
export const PREUVES: Record<Preuve, { nom: string; sens: string; classe: string }> = {
  officiel: { nom: 'Officiel', sens: 'La plateforme l’écrit elle-même : son aide, son blog technique.', classe: 'officiel' },
  observe: { nom: 'Observé ailleurs', sens: 'Des agences ou la presse le disent. Une piste, tant que tes chiffres ne le montrent pas.', classe: 'observe' },
  toi: { nom: 'Vérifié chez toi', sens: 'Tes chiffres ou tes tests le montrent. C’est la preuve qui pèse le plus.', classe: 'toi' },
}
export const ETATS_CONNAISSANCE: Record<EtatConnaissance, [string, '' | 'ok' | 'attention' | 'discret']> = {
  valider: ['À valider', 'attention'],
  validee: ['Validée', 'ok'],
  refusee: ['Refusée', 'discret'],
  perimee: ['Périmée', 'discret'],
}

// Ce que Nigrou reçoit dans le dossier d'une analyse : seulement ce qu'Ahmad a validé, sous un code (K1, K2…) qu'il cite.
export type Appui = { code: string; preuve: Preuve; preuve_dite: string; phrase: string; usage: string }
export const versAppuis = (validees: Pick<Connaissance, 'preuve' | 'phrase' | 'usage'>[]): Appui[] =>
  validees.map((k, i) => ({ code: `K${i + 1}`, preuve: k.preuve, preuve_dite: PREUVES[k.preuve].nom, phrase: k.phrase, usage: k.usage }))
