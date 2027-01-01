// Rapport : l'analyse et les recommandations (maquette validée par Ahmad le 27/12/2026). Nigrou écrit le brouillon à partir
// des chiffres du rapport du client, Rubis revérifie chaque nombre, Ahmad corrige et valide dans l'onglet « Rapport » ; le
// client ne voit que le texte validé. Ce fichier ne lit rien dans la base.
import { ADRESSE_IA, PAYS_IA, cleIA, entetesIA, refusIA } from './ia'
import { INTERDIT, modeleAnalyse, soigner, verificateur, type Dossier } from './nigrou-analyse'
import { CLES, lireTexte, type ClePartie, type TexteAnalyse } from './rapport-analyse-base'

export * from './rapport-analyse-base'

// ---------- Ce que Nigrou écrit ----------

const texte = { type: 'string' }
const calculs = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['valeur', 'formule'], properties: { valeur: { type: 'number' }, formule: texte } } }
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['parties', 'recos', 'test'],
  properties: {
    parties: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['cle', 'titre', 'detail', 'calculs'], properties: { cle: { type: 'string', enum: CLES }, titre: texte, detail: texte, calculs } },
    },
    recos: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['titre', 'pourquoi', 'calculs'], properties: { titre: texte, pourquoi: texte, calculs } } },
    test: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['nom', 'plateforme', 'budget_da'], properties: { nom: texte, plateforme: { type: 'string', enum: ['Meta', 'TikTok'] }, budget_da: { type: 'number' } } },
    },
  },
}

const CONSIGNE = `Tu es Nigrou, l’analyste publicitaire d’une agence de publicité en Algérie. Tu écris l’analyse et les recommandations du rapport que l’agence remet à son client. Le client lira ce texte dans son rapport, après la relecture de l’agence.

Tu écris AU CLIENT : en français, au vouvoiement, en phrases courtes et en mots simples, sans jargon et sans anglais (sauf les noms des plateformes et des emplacements, « ThruPlays » et les noms des vidéos que tu cites). Tu dis « nous » pour l’agence. Tu ne parles jamais de Nigrou, d’IA, d’outil, de commission, de marge, de dollars ni des coûts de l’agence.

LE DOSSIER (tous les montants sont en dinars : ce que chaque campagne a coûté au client, tout compris) :
- client, periode, lu_le.
- campagnes : chaque campagne du rapport : plateforme, objectif, état, dates, son résultat (« resultat_nom ») et leur nombre, l’objectif calculé et la part atteinte, « cout_da » (ce qu’elle a coûté), « cout_par_resultat_da » (le même chiffre que la colonne « Coût par résultat » du rapport ; si « par_mille » est vrai, il vaut pour 1 000 personnes touchées ou 1 000 impressions), « budget_consomme_da » (la colonne « Budget consommé »), impressions, couverture (personnes touchées), ThruPlays. Pour Meta : appels de 20 secondes et d’une minute, « accroche_pct » (part des affichages regardés au moins 3 secondes) et « tenue_pct » (part de ces vues allées jusqu’au ThruPlay).
- resultat_principal : le résultat qui compte le plus pour ce client, son total, son coût, son coût moyen et ses campagnes.
- pubs : les pubs de Meta : campagne, format, dates, coût, résultats et leur nom, coût par résultat, impressions, couverture, « repetition » (affichages par personne touchée), accroche, tenue, appels de 20 secondes et d’une minute.
- mois : mois par mois, le coût de toutes les campagnes, et pour le résultat principal son nombre, le coût des campagnes qui le comptent et son coût moyen.
- heures : [heure, résultats] du résultat principal. age_genre : [groupe, résultats]. emplacements : [emplacement, résultats, part du coût en %]. wilayas : pour chaque campagne de Meta, ses clics par wilaya (Meta ne donne pas les appels, les messages ni les prospects par wilaya).
- budget : les budgets de la période (total, consommé, disponible).
- periode_avant, s’il existe : les mêmes totaux sur la période d’avant, de même longueur.
- ventes, si elles sont saisies : les rendez-vous, ventes et chiffre d’affaires que le client a saisis, et le « retour » (dinars de chiffre d’affaires pour 1 dinar de pub).

TES RÈGLES, SANS EXCEPTION :
1. Aucun chiffre inventé. Chaque nombre que tu écris est soit un nombre du dossier, recopié tel quel, soit le résultat d’un calcul que tu déclares dans « calculs » de la même partie ou de la même recommandation : « valeur », et « formule » écrite seulement avec des nombres du dossier, les signes + - * / et des parenthèses. Un pourcentage, une somme, une différence, une moyenne sont des calculs : déclare-les. Rubis refait chaque calcul et signale à l’agence tout nombre qu’il ne retrouve pas.
2. Tu n’affirmes rien sur le fonctionnement des plateformes et tu ne cites aucun chiffre extérieur au dossier.
3. Tu ne juges pas une pub, une audience ou une idée sur peu de résultats : tu donnes ses chiffres et tu dis que c’est trop tôt pour conclure.
4. Comparer deux périodes, deux pubs ou deux plateformes donne une piste, pas une preuve : dis-le en mots simples.
5. Tu ne proposes JAMAIS de date de fin, de limite de diffusion ni de plafond de dépense.
6. Un montant en dinars n’est écrit que pour un coût par résultat (ou pour 1 000 personnes touchées ou 1 000 impressions) : ce qu’ont coûté une campagne, une pub, un mois ou toutes les campagnes se dit en part du coût, en %, jamais en dinars. Les montants s’écrivent en dinars, avec une espace entre les milliers, puis « DA » : sans décimale (« 1 201 DA »), sauf sous 10 DA où ils gardent deux décimales avec une virgule (« 0,57 DA »). Les pourcentages sans décimale (« 39 % »). Les dates en clair (« le 15 juillet 2026 »), jamais comme dans le dossier.
7. Les noms des campagnes sont des codes de l’agence : ne les recopie jamais. Désigne une campagne par son résultat et ses mois, et sa plateforme s’il le faut (« la campagne d’appels de juin », « la campagne de juillet-août », « une campagne TikTok »). Une pub se cite par son nom, entre guillemets français « », sans le traduire ni le raccourcir, seulement si ce nom parle au client (le titre ou le sujet d’une vidéo) ; sinon, et toujours pour un nom qui ressemble à une note de l’agence (« ERREUR », « TEST », « COPIE »…), désigne-la par son format et ses dates (« deux pubs en image, les 15 et 16 juillet »).
8. Chaque nombre dit ce qu’il mesure, dans la même phrase.
9. Sois juste : dis ce qui a bien marché et ce qui a coûté cher, sans flatter et sans rien promettre.
10. Cherche d’abord ce qui fausse la lecture : une pub qui a pris une grosse part du budget en peu de jours, un mois anormal, des appels qui ne durent pas.

CE QUE TU RENDS :
- parties : dans cet ordre, seulement celles que le dossier permet. « bilan » : chaque objectif du rapport, toutes plateformes comprises, atteint ou non, avec sa part atteinte. « creatifs » : les pubs qui ont le plus apporté, leur coût par résultat, l’accroche et la tenue des vidéos. « audience » : qui répond (âge, genre, heures, wilayas). « apres_clic » : ce qui se passe après le clic (pour des appels, leur durée ; pour des messages, les conversations ; pour une page, les vues de la page). « strategie » : la part du budget entre notoriété et résultats, les plateformes, les personnes à recibler. « couts » : le coût du résultat principal dans le temps, et ce qui l’explique. « avant_apres » : seulement si « periode_avant » existe. « rentabilite » : seulement si des ventes sont saisies. Pour chacune : « titre », une phrase courte qui porte son chiffre (90 caractères au plus) ; « detail », deux ou trois phrases (320 caractères au plus) ; « calculs ».
- recos : 3 à 5 recommandations, dans l’ordre où les faire, chacune appuyée sur un chiffre du dossier. « titre » : ce qu’il faut faire, à l’infinitif, 70 caractères au plus. « pourquoi » : une ou deux phrases. « calculs ».
- test : 1 à 3 audiences à tester avec un budget en plus, tirées des chiffres (les personnes qui ont vu les vidéos, une wilaya qui a cliqué, un groupe qui répond bien…). « nom » : l’audience en mots simples, 60 caractères au plus ; « plateforme » : Meta ou TikTok ; « budget_da » : un multiple de 10 000, le total des audiences entre 10 % et 30 % du coût total des campagnes. Si le dossier ne permet aucune audience à tester, rends une liste vide.`

export type ReponseRapport = { ok: true; texte: Omit<TexteAnalyse, 'tuiles' | 'cout_moyen'>; modele: string; entree: number; sortie: number } | { ok: false; erreur: string }

export async function demanderAnalyseRapport(titre: string, dossier: Dossier): Promise<ReponseRapport> {
  const cle = cleIA()
  if (!cle) return { ok: false, erreur: 'Il manque la clé de l’IA (ANTHROPIC_API_KEY) dans les variables de l’hébergement.' }
  const modele = modeleAnalyse()
  let r: Response
  try {
    r = await fetch(ADRESSE_IA, {
      method: 'POST',
      headers: entetesIA(cle),
      body: JSON.stringify({
        ...PAYS_IA,
        model: modele,
        max_tokens: 10000,
        system: CONSIGNE,
        messages: [{ role: 'user', content: `RAPPORT : ${titre}\n\nDOSSIER (JSON) :\n${JSON.stringify(dossier)}` }],
        output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      }),
      signal: AbortSignal.timeout(240_000),
    })
  } catch {
    return { ok: false, erreur: 'L’IA n’a pas répondu à temps. Réessaie.' }
  }
  const corps = (await r.json().catch(() => null)) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; stop_reason?: string; error?: { message?: string } } | null
  if (!r.ok || !corps) return { ok: false, erreur: refusIA(r.status, corps?.error?.message, modele) }
  if (corps.stop_reason === 'refusal') return { ok: false, erreur: 'L’IA a refusé d’écrire cette analyse. Réessaie.' }
  const brut = corps.content?.find((b) => b.type === 'text')?.text
  if (!brut || corps.stop_reason === 'max_tokens') return { ok: false, erreur: 'L’IA n’a pas fini sa réponse. Réessaie.' }
  try {
    const lu = JSON.parse(brut) as { parties?: unknown; recos?: unknown; test?: unknown }
    if (!Array.isArray(lu.parties) || !Array.isArray(lu.recos) || !Array.isArray(lu.test)) throw new Error('forme')
    const t = lireTexte({ parties: lu.parties, recos: lu.recos, test: (lu.test as { nom?: unknown; plateforme?: unknown; budget_da?: unknown }[]).map((a) => ({ nom: a?.nom, plateforme: a?.plateforme, budget: a?.budget_da })) })
    return { ok: true, texte: { parties: t.parties, recos: t.recos, test: t.test }, modele, entree: Number(corps.usage?.input_tokens ?? 0), sortie: Number(corps.usage?.output_tokens ?? 0) }
  } catch {
    return { ok: false, erreur: 'La réponse de l’IA n’a pas la forme attendue. Réessaie.' }
  }
}

// ---------- Les règles, tenues par Rubis ----------

// Ce que le dossier permet : « Avant / après » sans période d'avant, ou « Rentabilité » sans ventes saisies, se retirent ;
// une recommandation qui propose une date de fin ou une limite de diffusion aussi (règle d'Ahmad du 5/11/2026).
export function tenirLesReglesRapport(t: TexteAnalyse, dossier: Dossier): TexteAnalyse {
  const ventes = dossier.ventes as { saisies?: boolean } | null | undefined
  const permis = (cle: ClePartie) => (cle === 'avant_apres' ? Boolean(dossier.periode_avant) : cle === 'rentabilite' ? Boolean(ventes?.saisies) : true)
  return { ...t, parties: t.parties.filter((p) => permis(p.cle)), recos: t.recos.filter((r) => !INTERDIT.test(`${r.titre} ${r.pourquoi}`)) }
}

// Chaque nombre écrit est revérifié sur le dossier, puis mis en forme (dates en clair). Une correction d'Ahmad se revérifie
// pareil à la validation : il voit ce que Rubis n'a pas retrouvé, mais c'est lui qui décide.
export function reverifierRapport(t: TexteAnalyse, dossier: Dossier): TexteAnalyse {
  const declares = [...t.parties, ...t.recos].flatMap((x) => x.calculs ?? [])
  // Les budgets que Nigrou propose lui-même pour le test se citent aussi, et « 1 000 » d'un coût pour 1 000 personnes.
  const budgets = t.test.map((a) => a.budget)
  const manquants = verificateur({ ...dossier, budgets_proposes: [...budgets, budgets.reduce((s, b) => s + b, 0)] }, declares, [1000])
  return {
    ...t,
    parties: t.parties.map((p) => ({ ...p, titre: soigner(p.titre), detail: soigner(p.detail), a_verifier: manquants([p.titre, p.detail]) })),
    recos: t.recos.map((r) => ({ ...r, titre: soigner(r.titre), pourquoi: soigner(r.pourquoi), a_verifier: manquants([r.titre, r.pourquoi]) })),
  }
}

