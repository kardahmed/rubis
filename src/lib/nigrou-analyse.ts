// Nigrou analyste (maquette validée par Ahmad le 16/12/2026) : l'analyse des campagnes d'un client.
// La base calcule le dossier (nigrou_dossier), l'IA écrit ce qu'elle y lit, et Rubis revérifie chaque nombre :
// un nombre écrit par l'IA est soit dans le dossier, soit la valeur d'un calcul déclaré dont la formule se refait avec le dossier.
// Ce fichier ne lit rien dans la base : il sert à l'action « Analyser » et, plus tard, aux analyses programmées.
import { ADRESSE_IA, PAYS_IA, TARIF_PAYS_IA, cleIA, entetesIA, refusIA } from './ia'

export type Calcul = { valeur: number; formule: string }
export type Ou = 'campagnes' | 'ensembles' | 'pubs' | 'colonnes' | 'qui_repond' | 'resultats_reels' | 'reperes'
// « appuis » : les codes des connaissances validées (K1, K2…) sur lesquelles le constat ou l'action s'appuie.
export type Constat = { titre: string; detail: string; preuve: string; ou: Ou; calculs: Calcul[]; appuis?: string[]; a_verifier?: string[] }
export type GenreAction = 'regle' | 'indicateur' | 'test' | 'client' | 'creatifs' | 'meta' | 'resultats'
export type ActionProposee = { titre: string; pourquoi: string; genre: GenreAction; calculs: Calcul[]; appuis?: string[]; a_verifier?: string[] }
export type EtatVerdict = 'rentable' | 'a_corriger' | 'inconnu' | 'arret'
export type ResultatAnalyse = { verdict: { etat: EtatVerdict; phrase: string; suite: string; a_verifier?: string[] }; constats: Constat[]; actions: ActionProposee[]; inconnus: string[] }
export type Dossier = Record<string, unknown>

// Le nom de chaque état, et la couleur de sa pastille.
export const ETATS_VERDICT: Record<EtatVerdict, [string, '' | 'ok' | 'alerte' | 'discret']> = {
  rentable: ['Rentable', 'ok'],
  a_corriger: ['À corriger', 'alerte'],
  inconnu: ['On ne sait pas', ''],
  arret: ['À l’arrêt', 'discret'],
}
export const GENRES_ACTION: Record<GenreAction, string> = { regle: 'Règle de Nigrou', indicateur: 'Indicateur', test: 'Test', client: 'Chez le client', creatifs: 'Créatifs', meta: 'Sur Meta', resultats: 'Résultats réels' }
export const OU_LE_VOIR: Record<Ou, string> = { campagnes: 'Media buying, campagnes', ensembles: 'Media buying, ad sets', pubs: 'Media buying, pubs', colonnes: 'Media buying, colonnes', qui_repond: 'Qui répond le mieux', resultats_reels: 'Résultats réels', reperes: 'Repères maison' }

// ---------- Le plan d'un client ----------

// Une décision d'Ahmad sur un conseil. plan : à faire ; fait : fait le « fait_le » ; ecarte : il a répondu « Pas maintenant ».
export type EtatDecision = 'plan' | 'fait' | 'ecarte'
export type LignePlan = { id: string; cle: string; client_id: string | null; analyse_id: string | null; rang: number; titre: string; pourquoi: string; genre: GenreAction; etat: EtatDecision; cree_le: string; fait_le: string | null }

// Le plan tel que Nigrou le lit dans le dossier : ce qui est au plan, ce qui est fait, et ce qui a été écarté il y a moins
// de soixante jours. Passé ce délai, un conseil écarté peut revenir.
const ECARTE_JOURS = 60
export function planPourNigrou(lignes: LignePlan[], jour: string): { conseil: string; etat: string; depuis: string }[] {
  const limite = new Date(Date.parse(`${jour}T00:00:00Z`) - ECARTE_JOURS * 86_400_000).toISOString().slice(0, 10)
  return lignes
    .filter((l) => l.etat !== 'ecarte' || l.cree_le.slice(0, 10) >= limite)
    .slice(0, 30)
    .map((l) => ({ conseil: l.titre, etat: l.etat === 'plan' ? 'au plan' : l.etat === 'fait' ? 'fait' : 'écarté', depuis: l.etat === 'fait' && l.fait_le ? l.fait_le : l.cree_le.slice(0, 10) }))
}

// ---------- L'appel à l'IA ----------

export const modeleAnalyse = () => process.env.ANTHROPIC_MODEL_ANALYSE || 'claude-opus-5-5'
// Prix par million de jetons (entrée, sortie), lus sur platform.claude.com le 16/12/2026. Un modèle absent : pas de coût affiché.
const PRIX: Record<string, [number, number]> = { 'claude-fable-5-2': [8, 40], 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] }
export const coutUsd = (modele: string, entree: number, sortie: number): number | null => {
  const p = PRIX[modele]
  return p ? Math.round(((entree * p[0] + sortie * p[1]) * TARIF_PAYS_IA / 1_000_000) * 10000) / 10000 : null
}

const texte = { type: 'string' }
const calculs = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['valeur', 'formule'], properties: { valeur: { type: 'number' }, formule: texte } } }
const appuis = { type: 'array', items: texte }
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'constats', 'actions', 'inconnus'],
  properties: {
    verdict: { type: 'object', additionalProperties: false, required: ['etat', 'phrase', 'suite'], properties: { etat: { type: 'string', enum: ['rentable', 'a_corriger', 'inconnu', 'arret'] }, phrase: texte, suite: texte } },
    constats: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['titre', 'detail', 'preuve', 'ou', 'calculs', 'appuis'],
        properties: { titre: texte, detail: texte, preuve: texte, ou: { type: 'string', enum: ['campagnes', 'ensembles', 'pubs', 'colonnes', 'qui_repond', 'resultats_reels', 'reperes'] }, calculs, appuis },
      },
    },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['titre', 'pourquoi', 'genre', 'calculs', 'appuis'],
        properties: { titre: texte, pourquoi: texte, genre: { type: 'string', enum: ['regle', 'indicateur', 'test', 'client', 'creatifs', 'meta', 'resultats'] }, calculs, appuis },
      },
    },
    inconnus: { type: 'array', items: texte },
  },
}

const CONSIGNE = `Tu es Nigrou, l’analyste publicitaire d’Ahmad, media buyer en Algérie. Tu analyses les campagnes Meta d’un de ses clients à partir du DOSSIER, calculé par Rubis dans sa base. Tu écris pour Ahmad : en français, au tutoiement, en phrases courtes et en mots simples, sans jargon et sans anglais. Tu dis « ensemble » pour un ad set et « pub » pour une ad.

LE DOSSIER (tous les montants sont en dollars, sauf dans « ventes ») :
- total : la dépense, les appels, les prospects, les conversations. « resultats » : le nombre du résultat principal, nommé dans « resultat_nom ». « depense_des_campagnes_a_resultat » : la dépense des seules campagnes qui comptent ce résultat.
- campagnes, ensembles, pubs : leurs chiffres depuis le début. « part_de_son_ensemble_pct » : la part de la dépense de son ensemble qu’une pub a reçue. « budget_par_jour », « budget_total », « depense_par_jour », « jour_le_plus_cher » : pour repérer un budget ou un jour anormal.
- appels : les appels lancés (Meta compte l’appel dès qu’il est lancé). appels_20s et appels_60s : ceux qui ont duré au moins 20 secondes et au moins une minute ; ce sont des estimations de Meta. rappels : les demandes de rappel.
- mois : la dépense et les résultats mois par mois.
- age_genre : [groupe, nombre de résultats]. heures : [heure, nombre de résultats]. plateformes : [nom, résultats, impressions]. wilayas_en_clics : [wilaya, clics] ; Meta ne donne pas les appels, les messages ni les prospects par wilaya.
- reperes_maison : pour une campagne, le coût qu’Ahmad paie d’habitude pour ce résultat dans ce pays, calculé sur ses campagnes passées. Sous « bon_sous » le coût est bon, au-dessus de « cher_au_dessus » il est cher, entre les deux il est normal. « note » : ce que le repère dit du coût de cette campagne.
- ventes : ce qui est saisi dans Rubis, en dinars (rendez-vous, ventes, chiffre d’affaires, budget consommé au prix convenu avec le client, et « retour » : dinars de chiffre d’affaires pour 1 dinar de pub). « saisies : false » : rien n’est saisi.
- retour_vise : le retour que ce client vise, ou null s’il n’est pas réglé.
- connaissances : ce qu’Ahmad a validé sur les plateformes et sur ses comptes. Chacune a un code (K1, K2…), une preuve (« Officiel » : la plateforme l’écrit ; « Observé ailleurs » : des agences ou la presse le disent ; « Vérifié chez toi » : ses chiffres le montrent), sa phrase, et « usage » : ce que tu dois en faire. La liste peut être vide.
- plan : ce qu’Ahmad a déjà décidé sur tes conseils précédents pour ce client. « au plan » : il va le faire ; « fait » : c’est fait depuis la date donnée ; « écarté » : il a répondu « Pas maintenant ». La liste peut être vide.

TES RÈGLES, SANS EXCEPTION :
1. Aucun chiffre inventé. Chaque nombre que tu écris est soit un nombre du dossier, recopié tel quel, soit le résultat d’un calcul que tu déclares dans « calculs » du même constat ou de la même action : « valeur », et « formule » écrite seulement avec des nombres du dossier, les signes + - * / et des parenthèses (exemple : "(664.05 - 413.99) / (324 - 54)"). Un pourcentage, une somme, une différence, une moyenne sont des calculs : déclare-les. Rubis refait chaque calcul et signale à Ahmad tout nombre qu’il ne retrouve pas.
2. Tu n’affirmes rien sur le fonctionnement de Meta qui ne soit pas écrit ci-dessus ou dans « connaissances ». Tu ne cites aucun chiffre extérieur au dossier. Quand un constat ou une action s’appuie sur une connaissance, mets son code dans « appuis » ; sinon « appuis » reste vide. Une connaissance « Observé ailleurs » est une piste, pas une règle : dis-le, et propose plutôt de la tester.
3. Tu ne juges pas une pub, un ensemble ou une idée sur peu de dépense ou peu de résultats : tu donnes ses chiffres et tu dis que c’est trop tôt.
4. Comparer deux périodes, deux budgets ou deux pubs différents donne une piste, pas une preuve : dis-le.
5. État « rentable » : seulement si des ventes sont saisies et que le retour visé existe et est atteint. Ventes saisies et retour sous le visé : « a_corriger ». Sans ventes saisies ou sans retour visé : « inconnu ». Deux exceptions : « a_corriger » si un coût est clairement anormal sur une campagne qui dépense encore (la fin de « periode » est proche de « lu_le ») ; « arret » si rien n’a dépensé. Une anomalie passée, sur des campagnes terminées, se dit dans tes phrases et tes constats, mais l’état reste « inconnu » : il n’y a plus rien à corriger aujourd’hui.
6. Tu ne proposes JAMAIS de date de fin, de limite de diffusion ni de plafond de dépense sur une campagne : c’est Ahmad qui arrête une campagne. Tu peux proposer une règle de Nigrou qui le prévient.
7. Tu proposes, Ahmad décide. Rien ne se fait sur Meta sans sa confirmation.
8. Les montants s’écrivent avec une virgule et toujours deux décimales, puis « $ » (« 1 061,83 $ » ; 699.3 dans le dossier s’écrit « 699,30 $ »). Les pourcentages sans décimale (« 39 % »). Les grands nombres avec une espace (« 2 028 822 »). Les dates en clair (« le 16 juillet 2026 »), jamais comme dans le dossier (« 2026-07-16 »).
9. Cherche d’abord ce qui fausse la lecture : une dépense anormale sur un jour, un ensemble dont le budget par jour dépasse de loin les autres, une pub qui prend presque toute la dépense de son ensemble, des appels lancés qui ne durent pas.
10. Pour une campagne d’appels, juge sur le coût de l’appel d’une minute quand il existe, pas seulement sur l’appel lancé.
11. Nomme les campagnes, les ensembles et les pubs comme dans le dossier, entre guillemets français « », sans les traduire ni les raccourcir.
12. Chaque nombre dit ce qu’il mesure, dans la même phrase. Jamais « le double de 16,98 $ » sans dire de quoi : écris « 16,98 $, la plus forte dépense d’un jour des autres ensembles ».
13. Ne repropose pas un conseil qui est déjà « au plan », « fait » ou « écarté » dans « plan », même avec d’autres mots. Si un conseil « fait » a pu changer les chiffres depuis sa date, dis ce que tu vois avant et après : c’est une piste, pas une preuve.

CE QUE TU RENDS :
- verdict : « etat » ; « phrase » : une seule phrase courte, vingt-cinq mots au plus, qui dit si le budget est rentable, ou pourquoi tu ne le sais pas ; « suite » : une phrase qui commence par « Ce que je sais : » avec les deux ou trois chiffres qui comptent.
- constats : 3 à 6, du plus important au moins important. « titre » : une phrase courte qui porte son chiffre. « detail » : une ou deux phrases qui l’expliquent. « preuve » : les nombres exacts qui le montrent. « ou » : l’écran de Rubis où Ahmad peut le vérifier (campagnes, ensembles, pubs ; colonnes pour les appels de 20 secondes et d’une minute ; qui_repond pour l’âge, le genre, les heures, les plateformes et les wilayas ; resultats_reels pour les ventes ; reperes pour les repères maison).
- actions : 3 à 6, dans l’ordre où tu les ferais, chacune appuyée sur un constat. « titre » : ce qu’il faut faire, à l’infinitif. « pourquoi » : une ou deux phrases. « genre » : regle (une règle de Nigrou qui prévient Ahmad ou met en pause), indicateur (un chiffre à suivre), test (deux choses à comparer à budget égal), client (à demander ou à dire au client), creatifs (ce qu’il faut produire : des idées, jamais des textes de pub), meta (un réglage à changer sur Meta, qu’Ahmad confirmera), resultats (saisir les ventes dans Rubis).
- inconnus : 2 à 5 choses que le dossier ne permet pas de savoir, chacune en une phrase.`

export type Reponse = { ok: true; resultat: ResultatAnalyse; modele: string; entree: number; sortie: number } | { ok: false; erreur: string }
// Une valeur rendue par l'IA, ramenée à l'une des clés connues ; sinon la valeur par défaut.
const parmi = <T extends string>(v: unknown, connus: Record<T, unknown>, defaut: T): T => {
  const s = String(v ?? '').trim().toLowerCase()
  return s in connus ? (s as T) : defaut
}

export async function demanderAnalyse(titre: string, dossier: Dossier, plus: string[] = []): Promise<Reponse> {
  const cle = cleIA()
  if (!cle) return { ok: false, erreur: 'Il manque la clé de l’IA (ANTHROPIC_API_KEY) dans les variables de l’hébergement.' }
  const modele = modeleAnalyse()
  const message = [`PÉRIMÈTRE : ${titre}`, ...plus, `DOSSIER (JSON) :\n${JSON.stringify(dossier)}`].join('\n\n')
  let r: Response
  try {
    r = await fetch(ADRESSE_IA, {
      method: 'POST',
      headers: entetesIA(cle),
      body: JSON.stringify({ ...PAYS_IA, model: modele, max_tokens: 12000, system: CONSIGNE, messages: [{ role: 'user', content: message }], output_config: { format: { type: 'json_schema', schema: SCHEMA } } }),
      signal: AbortSignal.timeout(240_000),
    })
  } catch {
    return { ok: false, erreur: 'L’IA n’a pas répondu à temps. Réessaie.' }
  }
  const corps = (await r.json().catch(() => null)) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; stop_reason?: string; error?: { type?: string; message?: string } } | null
  if (!r.ok || !corps) return { ok: false, erreur: refusIA(r.status, corps?.error?.message, modele) }
  if (corps.stop_reason === 'refusal') return { ok: false, erreur: 'L’IA a refusé d’écrire cette analyse. Réessaie.' }
  const brut = corps.content?.find((b) => b.type === 'text')?.text
  if (!brut || corps.stop_reason === 'max_tokens') return { ok: false, erreur: 'L’IA n’a pas fini sa réponse. Réessaie.' }
  try {
    const lu = JSON.parse(brut) as ResultatAnalyse
    if (!lu?.verdict || !Array.isArray(lu.constats) || !Array.isArray(lu.actions) || !Array.isArray(lu.inconnus)) throw new Error('forme')
    // L'API peut rendre une valeur de liste fermée avec une autre casse (sa documentation le dit) : elle se relit en minuscules.
    const resultat: ResultatAnalyse = {
      ...lu,
      verdict: { ...lu.verdict, etat: parmi(lu.verdict.etat, ETATS_VERDICT, 'inconnu') },
      constats: lu.constats.map((c) => ({ ...c, ou: parmi(c.ou, OU_LE_VOIR, 'campagnes') })),
      actions: lu.actions.map((a) => ({ ...a, genre: parmi(a.genre, GENRES_ACTION, 'client') })),
    }
    return { ok: true, resultat, modele, entree: Number(corps.usage?.input_tokens ?? 0), sortie: Number(corps.usage?.output_tokens ?? 0) }
  } catch {
    return { ok: false, erreur: 'La réponse de l’IA n’a pas la forme attendue. Réessaie.' }
  }
}

// ---------- Les règles d'Ahmad, tenues par Rubis et pas seulement demandées à l'IA ----------

// Jamais de date de fin ni de limite de diffusion (règle d'Ahmad du 5/11/2026) : une action qui en propose une est retirée.
export const INTERDIT = /date de fin|fin de diffusion|limite de diffusion|limiter la diffusion|plafond de d[ée]pense|limite de d[ée]penses? (de|du|sur) (la |le |les |sa |son |ses )?(campagne|compte)/i
// « Rentable » ne se dit qu'avec des ventes saisies et un retour visé.
export function tenirLesRegles(a: ResultatAnalyse, dossier: Dossier): ResultatAnalyse {
  const ventes = dossier.ventes as { saisies?: boolean } | null | undefined
  const peutEtreRentable = Boolean(ventes?.saisies) && Number(dossier.retour_vise) > 0
  // « À corriger » sans ventes saisies ne vaut que pour des campagnes qui dépensent encore. Une anomalie passée se dit dans
  // l'analyse, mais il n'y a plus rien à corriger aujourd'hui (maquette validée : Benzamia, campagnes finies en août, « On ne sait pas »).
  const fin = Date.parse(String((dossier.periode as { au?: unknown } | null | undefined)?.au ?? ''))
  const lu = Date.parse(String(dossier.lu_le ?? ''))
  const terminee = Number.isFinite(fin) && Number.isFinite(lu) && lu - fin > 7 * 86_400_000
  const etat: EtatVerdict = a.verdict.etat === 'rentable' && !peutEtreRentable ? 'inconnu' : a.verdict.etat === 'a_corriger' && !ventes?.saisies && terminee ? 'inconnu' : a.verdict.etat
  // Un appui ne tient que si son code est celui d'une connaissance donnée dans le dossier.
  const codes = new Set((Array.isArray(dossier.connaissances) ? (dossier.connaissances as { code?: unknown }[]) : []).map((k) => String(k?.code ?? '')))
  const tenus = (liste: unknown) => (Array.isArray(liste) ? [...new Set(liste.map((x) => String(x).trim()).filter((x) => codes.has(x)))] : [])
  return {
    ...a,
    verdict: { ...a.verdict, etat },
    constats: a.constats.map((c) => ({ ...c, appuis: tenus(c.appuis) })),
    actions: a.actions.filter((x) => !INTERDIT.test(`${x.titre} ${x.pourquoi}`)).map((x) => ({ ...x, appuis: tenus(x.appuis) })),
  }
}

// ---------- Revérifier chaque nombre ----------

// Les nombres du dossier ; et, à part, les chiffres écrits dans ses noms et ses dates (« DUPLEX 1-0560 », « 2026-07-16 »).
export function nombresDuDossier(d: unknown, sortie: { vrais: number[]; noms: Set<number> } = { vrais: [], noms: new Set() }) {
  if (typeof d === 'number' && Number.isFinite(d)) sortie.vrais.push(d)
  else if (typeof d === 'string') {
    if (/^-?\d+(\.\d+)?$/.test(d)) sortie.vrais.push(Number(d))
    else for (const m of d.match(/\d+/g) ?? []) sortie.noms.add(Number(m))
  } else if (Array.isArray(d)) for (const x of d) nombresDuDossier(x, sortie)
  else if (d && typeof d === 'object') for (const x of Object.values(d)) nombresDuDossier(x, sortie)
  return sortie
}
const arrondi = (n: number, decimales: number) => Math.round(n * 10 ** decimales) / 10 ** decimales
// « x », écrit avec k décimales, est-il un des nombres connus une fois arrondi pareil ?
const connu = (x: number, decimales: number, nombres: number[]) => nombres.some((n) => Math.abs(arrondi(n, decimales) - x) < 1e-9)

// Une formule faite de nombres, de + - * / et de parenthèses. Rien d'autre ne passe : pas de nom, pas de fonction.
export function evaluer(formule: string): { valeur: number; nombres: number[] } | null {
  const f = formule.replace(/\s/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/(\d),(\d)/g, '$1.$2')
  if (!f || f.length > 400 || !/^[0-9.+\-*/()]+$/.test(f)) return null
  const nombres: number[] = []
  let i = 0
  const facteur = (): number => {
    if (f[i] === '-') {
      i++
      return -facteur()
    }
    if (f[i] === '(') {
      i++
      const v = somme()
      if (f[i] !== ')') throw new Error('parenthèse')
      i++
      return v
    }
    const m = /^\d+(\.\d+)?/.exec(f.slice(i))
    if (!m) throw new Error('nombre')
    i += m[0].length
    nombres.push(Number(m[0]))
    return Number(m[0])
  }
  const produit = (): number => {
    let v = facteur()
    while (f[i] === '*' || f[i] === '/') {
      const op = f[i++]
      const d = facteur()
      v = op === '*' ? v * d : v / d
    }
    return v
  }
  const somme = (): number => {
    let v = produit()
    while (f[i] === '+' || f[i] === '-') {
      const op = f[i++]
      const d = produit()
      v = op === '+' ? v + d : v - d
    }
    return v
  }
  try {
    const valeur = somme()
    return i === f.length && Number.isFinite(valeur) ? { valeur, nombres } : null
  } catch {
    return null
  }
}

// Une espace, insécable ou fine : celle qui sépare les milliers et précède « $ » ou « % ». Écrite ici une fois, en clair.
const ESPACE = '[ \\u00A0\\u202F]'
const LETTRE = '[A-Za-zÀ-ÿ]'
const MOIS = '(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv\\.|févr\\.|fév\\.|avr\\.|juil\\.|sept\\.|oct\\.|nov\\.|déc\\.)'
const NOMBRE = `(\\d{1,3}(?:${ESPACE}\\d{3})+|\\d+)(?:,(\\d+))?`
const APRES_UNITE = new RegExp(`^${ESPACE}?(\\$|%|€|DA(?!${LETTRE}))`)
// Une durée, un âge, une date, un rang, un format d'image : ce ne sont pas des chiffres de campagne.
const APRES_HORS_SUJET = new RegExp(
  `^(${ESPACE}?(h|s|sec|secondes?|min|minutes?|heures?|jours?|j|ans?|mois|semaines?|fois)(?!${LETTRE})|${ESPACE}?${MOIS}(?!${LETTRE})|${ESPACE}?(à|et|-|–)${ESPACE}?\\d+${ESPACE}?ans|(er|re|e|ème)(?!${LETTRE})|[x×]\\d|/)`,
  'i',
)
const AVANT_COLLE = /[A-Za-zÀ-ÿ_×/–-]/
const APRES_POURCENT = new RegExp(`^${ESPACE}?%`)
// « pour 1 000 personnes touchées », « par 1 000 impressions » : une unité de mesure, pas un chiffre du dossier.
const AVANT_MILLE = /(pour|par|les)\s$/i
export type NombreEcrit = { ecrit: string; valeur: number; decimales: number; unite: boolean; pourcent: boolean }
// Les nombres d'un texte qui doivent se retrouver : les montants, les pourcentages, les nombres à virgule et les comptes.
// Un jour du mois, une heure, une année, une durée, un âge, un petit compte (« 2 pubs ») ne se vérifient pas.
export function nombresDuTexte(t: string): NombreEcrit[] {
  const sortie: NombreEcrit[] = []
  // Un nom entre guillemets (« DUPLEX2026-0561 73 97 62 ») n'est pas un chiffre à retrouver.
  t = t.replace(/«[^»]*»/g, ' ')
  const re = new RegExp(NOMBRE, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(t))) {
    const apres = t.slice(m.index + m[0].length, m.index + m[0].length + 20)
    const avant = t.slice(Math.max(0, m.index - 1), m.index)
    const entier = Number(m[1].replace(/\s/g, ''))
    const decimales = m[2]?.length ?? 0
    const valeur = decimales ? Number(`${entier}.${m[2]}`) : entier
    const unite = APRES_UNITE.test(apres)
    // Collé à une lettre, à un tiret ou à une barre : un nom de pub (« C3 »), une tranche (« 25-54 »), une date (« 16/07 »).
    if (AVANT_COLLE.test(avant)) continue
    if (!unite && !decimales) {
      if (entier <= 31) continue
      if (entier >= 2020 && entier <= 2035) continue
      if (APRES_HORS_SUJET.test(apres)) continue
      if (entier === 1000 && AVANT_MILLE.test(t.slice(Math.max(0, m.index - 6), m.index))) continue
    }
    sortie.push({ ecrit: m[0], valeur, decimales, unite, pourcent: APRES_POURCENT.test(apres) })
  }
  return sortie
}
// Tous les nombres écrits dans un texte, petits comptes compris (« 8 appels ») : ils servent à refaire un pourcentage du même bloc.
function nombresBruts(t: string): { valeur: number; decimales: number }[] {
  const sortie: { valeur: number; decimales: number }[] = []
  const propre = t.replace(/«[^»]*»/g, ' ')
  const re = new RegExp(NOMBRE, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(propre))) {
    if (AVANT_COLLE.test(propre.slice(Math.max(0, m.index - 1), m.index))) continue
    const entier = Number(m[1].replace(/\s/g, ''))
    const decimales = m[2]?.length ?? 0
    sortie.push({ valeur: decimales ? Number(`${entier}.${m[2]}`) : entier, decimales })
  }
  return sortie
}

// La mise en forme que l'IA oublie parfois, refaite par Rubis hors des noms entre guillemets :
// « 699,3 $ » devient « 699,30 $ » et « 2026-07-16 » devient « 16 juil. 2026 ».
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const UNE_DECIMALE = new RegExp(`(\\d),(\\d)(${ESPACE}?\\$)`, 'g')
export function soigner(texte: unknown): string {
  return String(texte ?? '')
    .split(/(«[^»]*»)/)
    .map((bout) =>
      bout.startsWith('«')
        ? bout
        : bout
            .replace(/\b(20\d{2})-(\d{2})-(\d{2})\b/g, (tout, annee: string, mois: string, jour: string) => (Number(mois) >= 1 && Number(mois) <= 12 && Number(jour) >= 1 && Number(jour) <= 31 ? `${Number(jour)} ${MOIS_COURTS[Number(mois) - 1]} ${annee}` : tout))
            .replace(UNE_DECIMALE, (_tout, avant: string, decimale: string, apres: string) => `${avant},${decimale}0${apres}`),
    )
    .join('')
}

// Le vérificateur d'un texte écrit par l'IA sur un dossier : il rend, pour un bloc de textes, les nombres que Rubis ne retrouve
// ni dans le dossier ni dans un calcul déclaré qu'il a refait. Il sert aux analyses de Nigrou et à l'analyse du rapport client.
// « enPlus » : des nombres connus hors du dossier (le numéro du bon de commande écrit dans le titre).
export function verificateur(dossier: Dossier, declares: Calcul[], enPlus: number[] = []): (textes: string[]) => string[] {
  const { vrais, noms } = nombresDuDossier(dossier)
  for (const n of enPlus) noms.add(n)
  // Un calcul est bon quand sa formule se refait et que chacun de ses nombres vient du dossier, d'un autre calcul déjà refait,
  // ou est une constante évidente (un petit entier, 60, 100, 1 000).
  const refaits: number[] = []
  const faits = new Set<Calcul>()
  for (let tour = 0; tour < 4; tour++) {
    let avance = false
    for (const c of declares) {
      if (faits.has(c)) continue
      const e = evaluer(c.formule)
      if (!e) continue
      const sources = [...vrais, ...refaits]
      const sains = e.nombres.every((n) => (Number.isInteger(n) && (n <= 31 || n === 60 || n === 100 || n === 1000)) || sources.some((b) => Math.abs(b - n) < 0.006 || Math.abs(Math.round(b) - n) < 1e-9))
      if (!sains) continue
      faits.add(c)
      refaits.push(e.valeur)
      avance = true
    }
    if (!avance) break
  }
  // Les nombres écrits dans les connaissances validées (« environ 50 résultats », « + 2,4 % ») sont connus eux aussi.
  const savoir = nombresDuTexte(JSON.stringify(dossier.connaissances ?? '')).map((n) => n.valeur)
  const connus = [...vrais, ...refaits, ...savoir]
  return (textes: string[]) => {
    const bloc = textes.map((t) => String(t ?? ''))
    // Un pourcentage que l'IA n'a pas déclaré se refait quand même avec deux nombres retrouvés du même bloc
    // (« 594 appels lancés, 166 de 20 secondes (28 %) » : 166 / 594 = 28 %).
    const bases = bloc.flatMap(nombresBruts).filter((n) => n.valeur > 0 && connu(n.valeur, n.decimales, connus)).map((n) => n.valeur)
    const partDuBloc = (n: NombreEcrit) => n.pourcent && bases.some((x) => bases.some((y) => y > x && Math.abs(arrondi((100 * x) / y, n.decimales) - n.valeur) < 1e-9))
    return [
      ...new Set(
        bloc.flatMap((t) =>
          nombresDuTexte(t)
            .filter((n) => !connu(n.valeur, n.decimales, connus) && !(!n.unite && n.decimales === 0 && noms.has(n.valeur)) && !partDuBloc(n))
            .map((n) => n.ecrit),
        ),
      ),
    ]
  }
}

// Chaque texte de l'analyse est relu : ce que Rubis ne retrouve ni dans le dossier ni dans un calcul refait est noté « à vérifier ».
export function reverifier(a: ResultatAnalyse, dossier: Dossier, enPlus: number[] = []): ResultatAnalyse {
  const declares = [...a.constats, ...a.actions].flatMap((x) => (Array.isArray(x.calculs) ? x.calculs : [])).filter((c) => c && typeof c.formule === 'string')
  const manquants = verificateur(dossier, declares, enPlus)
  // Les textes sont vérifiés tels que l'IA les a écrits, puis mis en forme (montants à deux décimales, dates en clair).
  return {
    verdict: { etat: a.verdict.etat, phrase: soigner(a.verdict.phrase), suite: soigner(a.verdict.suite), a_verifier: manquants([a.verdict.phrase, a.verdict.suite]) },
    constats: a.constats.slice(0, 8).map((c) => ({ ...c, titre: soigner(c.titre), detail: soigner(c.detail), preuve: soigner(c.preuve), a_verifier: manquants([c.titre, c.detail, c.preuve]) })),
    actions: a.actions.slice(0, 8).map((x) => ({ ...x, titre: soigner(x.titre), pourquoi: soigner(x.pourquoi), a_verifier: manquants([x.titre, x.pourquoi]) })),
    inconnus: a.inconnus.slice(0, 8).map((t) => soigner(t)),
  }
}
