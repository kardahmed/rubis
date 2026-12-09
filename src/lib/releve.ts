// Lecture d'un relevé bancaire en PDF (relevé de compte avec colonnes Date, Référence, Libellé, Débit, Crédit, Solde).
// Le PDF n'est jamais gardé : on n'en tire que la liste des opérations.

export type Operation = {
  date: string // AAAA-MM-JJ, date d'opération
  reference: string
  libelle: string
  debit: number // positif, dans la devise du compte (centimes compris)
  credit: number // positif, dans la devise du compte
  solde: number | null
}

export type Lecture = {
  operations: Operation[]
  debut: string | null
  fin: string | null
  // Lus sur le relevé (09/12/2026) : le numéro du compte, sa devise, et le solde de la dernière opération.
  numero: string
  devise: 'DZD' | 'USD' | 'EUR'
  solde: number | null
}

type Morceau = { ligne: number; colonne: number; texte: string; page: number }

const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/
const DEVISES = /^(DZD|USD|EUR)$/
const MONTANT = /^-?\d{1,3}(?:[  ]?\d{3})*,\d{2}$/
const versIso = (d: string) => {
  const m = DATE.exec(d.trim())
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
}
export const lireNombre = (t: string) => Number(t.replace(/[  ]/g, '').replace(',', '.'))

// Les pages tournées d'un quart de tour (relevés imprimés en paysage) : la ligne et la colonne s'échangent.
function morceaux(items: { str: string; transform: number[] }[], rotation: number, page: number): Morceau[] {
  return items
    .filter((it) => it.str.trim())
    .map((it) => {
      const [, , , , e, f] = it.transform
      const tourne = rotation === 90 || rotation === 270
      return { ligne: tourne ? e : -f, colonne: tourne ? f : e, texte: it.str.trim(), page }
    })
}

// Regroupe les morceaux en lignes (même hauteur, à 2 points près), de gauche à droite.
function enLignes(liste: Morceau[]) {
  const lignes: { y: number; page: number; elements: Morceau[] }[] = []
  for (const m of [...liste].sort((a, b) => a.page - b.page || a.ligne - b.ligne)) {
    const l = lignes.find((x) => x.page === m.page && Math.abs(x.y - m.ligne) <= 2)
    if (l) l.elements.push(m)
    else lignes.push({ y: m.ligne, page: m.page, elements: [m] })
  }
  for (const l of lignes) l.elements.sort((a, b) => a.colonne - b.colonne)
  return lignes
}

export async function lireReleve(pdf: Uint8Array): Promise<Lecture> {
  const { getDocumentProxy } = await import('unpdf')
  const doc = await getDocumentProxy(pdf)
  const tous: Morceau[] = []
  for (let n = 1; n <= Math.min(doc.numPages, 60); n++) {
    const page = await doc.getPage(n)
    const contenu = await page.getTextContent()
    tous.push(...morceaux(contenu.items as { str: string; transform: number[] }[], page.rotate, n))
  }
  const lignes = enLignes(tous)

  // Colonnes, lues sur l'en-tête du tableau (« Débit », « Crédit », « Solde », « Référence »).
  const entete = lignes.find((l) => ['Débit', 'Crédit'].every((mot) => l.elements.some((e) => e.texte.toLowerCase() === mot.toLowerCase())))
  if (!entete) throw new Error('Ce document ne ressemble pas à un relevé de compte : colonnes Débit et Crédit introuvables.')
  const x = (mot: RegExp) => entete.elements.find((e) => mot.test(e.texte))?.colonne ?? NaN
  const colonnes = { debit: x(/^d[ée]bit$/i), credit: x(/^cr[ée]dit$/i), solde: x(/^solde$/i), reference: x(/^r[ée]f[ée]rence$/i), libelle: x(/^libell[ée]$/i) }

  // Ligne d'opération : commence par une date et porte au moins un montant.
  const estOperation = (l: (typeof lignes)[number]) => DATE.test(l.elements[0]?.texte ?? '') && l.elements.some((e) => MONTANT.test(e.texte))
  const principales = lignes.filter(estOperation)
  // Le libellé est écrit au-dessus et au-dessous de la ligne d'opération : chaque ligne de texte va à l'opération la plus proche.
  const libelles = new Map<(typeof lignes)[number], { y: number; texte: string }[]>(principales.map((p) => [p, []]))
  for (const l of lignes) {
    if (l === entete || estOperation(l)) continue
    let proche: (typeof lignes)[number] | null = null
    for (const p of principales) if (p.page === l.page && Math.abs(p.y - l.y) <= 14 && (!proche || Math.abs(p.y - l.y) < Math.abs(proche.y - l.y))) proche = p
    if (proche) libelles.get(proche)!.push({ y: l.y, texte: l.elements.map((e) => e.texte).join(' ') })
  }

  const operations: Operation[] = principales.map((p) => {
    const montants = p.elements.filter((e) => MONTANT.test(e.texte))
    const pres = (cible: number) => montants.find((m) => Number.isFinite(cible) && Math.abs(m.colonne - cible) < 45)
    const debit = Math.abs(lireNombre(pres(colonnes.debit)?.texte ?? '0'))
    const credit = Math.abs(lireNombre(pres(colonnes.credit)?.texte ?? '0'))
    const dates = p.elements.filter((e) => DATE.test(e.texte))
    const ref = p.elements.find((e) => !DATE.test(e.texte) && !MONTANT.test(e.texte) && !DEVISES.test(e.texte) && (!Number.isFinite(colonnes.reference) || Math.abs(e.colonne - colonnes.reference) < 50))
    const surLaLigne = p.elements.filter((e) => e !== ref && !dates.includes(e) && !MONTANT.test(e.texte) && !DEVISES.test(e.texte)).map((e) => e.texte)
    const solde = pres(colonnes.solde)
    // Ordre de lecture : le texte au-dessus, celui de la ligne, puis celui au-dessous.
    const autour = libelles.get(p)!.sort((u, v) => u.y - v.y)
    const morceauxLibelle = [...autour.filter((t) => t.y < p.y).map((t) => t.texte), ...surLaLigne, ...autour.filter((t) => t.y > p.y).map((t) => t.texte)]
    return {
      date: versIso(dates[0]?.texte ?? ''),
      reference: ref?.texte ?? '',
      libelle: morceauxLibelle.join(' ').replace(/\s+/g, ' ').trim().slice(0, 240),
      debit,
      credit,
      solde: solde ? lireNombre(solde.texte) : null,
    }
  }).filter((o) => o.date && (o.debit > 0 || o.credit > 0))

  const dates = operations.map((o) => o.date).sort()
  // Le numéro du compte : 10 chiffres au-dessus du tableau. La devise : celle écrite sur les opérations.
  const dessus = lignes.filter((l) => l.page === 1 && l.y < entete.y).flatMap((l) => l.elements)
  const numero = dessus.find((e) => /^\d{10}$/.test(e.texte))?.texte ?? ''
  const vues = principales.flatMap((p) => p.elements.map((e) => e.texte)).filter((t) => DEVISES.test(t))
  const devise = (['USD', 'EUR'] as const).find((d) => vues.includes(d)) ?? 'DZD'
  // Le solde final : celui de l'opération la plus récente (le relevé les donne de la plus récente à la plus ancienne).
  const recentes = operations.filter((o) => o.date === dates[dates.length - 1] && o.solde !== null)
  const solde = recentes.length ? recentes[0].solde : null
  return { operations, debut: dates[0] ?? null, fin: dates[dates.length - 1] ?? null, numero, devise, solde }
}

// ---------- Sorties : catégorie proposée ----------

export const CATEGORIES = ['outils', 'publicite', 'banque', 'retrait', 'personnel', 'a_classer'] as const
export type Categorie = (typeof CATEGORIES)[number]
export const NOMS_CATEGORIES: Record<Categorie, string> = {
  outils: 'Abonnements d’outils',
  publicite: 'Publicité',
  banque: 'Frais bancaires',
  retrait: 'Retrait',
  personnel: 'Dépense personnelle',
  a_classer: 'À classer',
}

const OUTILS = /SUPABASE|CHATGPT|OPENAI|CLAUDE|ANTHROPIC|HOSTINGER|NOTION|CANVA|ADOBE|FIGMA|GOOGLE ?(WORKSPACE|ONE|CLOUD)|MICROSOFT|APPLE\.COM|ZAPIER|MAKE\.COM|HIGGSFIELD|ELEVENLABS|GAMMA|SHOPIFY|VERCEL|GITHUB|CAPCUT|FREEPIK|ENVATO/i
const PUBLICITE = /FACEBK|FACEBOOK|META ?ADS|\bMETA\b|TIKTOK|GOOGLE ?ADS|SNAP|LINKEDIN|PINTEREST/i
const BANQUE = /COMMISSION|TVA|INTERET|INTÉRÊT|FRAIS|AGIOS|TENUE DE COMPTE|PACK|COTISATION|TIMBRE/i
const RETRAIT = /RETRAIT|\bDAB\b|GAB/i

// Le marchand d'un paiement par carte : « … auprès de SUPABASE ».
export const marchand = (libelle: string) => /aupr[eè]s de\s+([^,]+?)(?:,|\s+Du:|$)/i.exec(libelle)?.[1]?.trim() ?? ''

// Les frais d'un paiement par carte (commission, TVA) portent la même référence que lui :
// ils prennent la catégorie du marchand trouvé sur l'une des lignes de cette référence.
export function categoriser(sorties: Operation[]): { categorie: Categorie; marchand: string }[] {
  const parReference = new Map<string, string>()
  for (const o of sorties) {
    const m = marchand(o.libelle)
    if (m && o.reference) parReference.set(o.reference, m)
  }
  return sorties.map((o) => {
    const m = marchand(o.libelle) || parReference.get(o.reference) || ''
    const texte = `${o.libelle} ${m}`
    if (m && PUBLICITE.test(m)) return { categorie: 'publicite', marchand: m }
    if (m && OUTILS.test(m)) return { categorie: 'outils', marchand: m }
    // Une commission ou une taxe est un frais bancaire, même liée à un retrait.
    if (/^(COMMISSION|TVA|FRAIS|AGIOS|INT[ÉE]R[ÊE]T)/i.test(o.libelle) || (BANQUE.test(texte) && !RETRAIT.test(texte))) return { categorie: 'banque', marchand: m }
    if (RETRAIT.test(texte)) return { categorie: 'retrait', marchand: m }
    return { categorie: 'a_classer', marchand: m }
  })
}

// ---------- Entrées : chèque ou virement, numéro du chèque ----------

// Une entrée est un chèque encaissé, un virement reçu, ou autre chose (versement, annulation, remboursement).
export function lireEntree(o: Operation): { mode: 'cheque' | 'virement' | 'autre'; cheque: string; tireur: string } {
  const texte = `${o.reference} ${o.libelle}`
  const cheque = /CH(?:Q|EQUE)/i.test(texte)
  const virement = /\bVIR|VIREMENT/i.test(texte)
  const numero = cheque ? (/TL-\s*(\d{5,})/i.exec(texte)?.[1] ?? /N[°o]\s*(?:TL-)?\s*(\d{5,})/i.exec(texte)?.[1] ?? '') : ''
  const tireur = (/donneur d.ordre\s*:?\s*(.+)$/i.exec(o.libelle) ?? /versement .*?de\s*:\s*(.+)$/i.exec(o.libelle))?.[1]?.trim() ?? ''
  return { mode: cheque ? 'cheque' : virement ? 'virement' : 'autre', cheque: numero, tireur }
}

// La rémunération versée par la banque sur un compte (règle du 09/12/2026 : elle part en Sadaka, sur son montant brut).
export const estRemuneration = (o: Operation) => o.credit > 0 && /r[ée]mun[ée]ration/i.test(o.libelle) && !/^IRG/i.test(o.libelle)
