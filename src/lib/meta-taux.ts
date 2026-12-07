import { aujourdhui, ajouterJours } from './calculs'
import { adminClient } from './supabase/admin'
import { createClient } from './supabase/server'

// Les taux du marché, jour par jour, pour les devises des comptes de Meta que Rubis lit.
// Source : les taux publiés chaque jour par le projet libre « currency-api » (fichier du jour, gardé par date).
// Un jour déjà enregistré ne se relit pas : le passé ne bouge plus.

const PREMIER_JOUR = '2024-03-02' // Le plus ancien jour que la source garde.
const adresses = (jour: string) => [
  `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${jour}/v1/currencies/usd.json`,
  `https://${jour}.currency-api.pages.dev/v1/currencies/usd.json`,
]

// Les unités d'une devise pour un dollar, ce jour-là. Null si la source n'a pas (encore) ce jour.
async function lireJour(jour: string): Promise<Record<string, number> | null> {
  for (const url of adresses(jour)) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: 'no-store' })
      if (!r.ok) continue
      const corps = (await r.json()) as { date?: string; usd?: Record<string, number> }
      if (corps.date !== jour || !corps.usd) continue
      return corps.usd
    } catch {
      // L'autre adresse, puis rien : le jour se reprendra à la lecture suivante.
    }
  }
  return null
}

// Remplit les jours qui manquent, du plus récent au plus ancien, dans le temps donné. Rend le nombre de taux ajoutés.
export async function remplirTaux(budgetMs = 20_000): Promise<number> {
  const admin = adminClient()
  const fin = Date.now() + budgetMs
  const { data: comptes } = await admin.from('meta_comptes').select('devise,cree_le').eq('lu', true).neq('devise', 'USD').neq('devise', '')
  const depuis = new Map<string, string>()
  for (const c of (comptes ?? []) as { devise: string; cree_le: string | null }[]) {
    const premier = (c.cree_le ?? PREMIER_JOUR).slice(0, 10)
    const debut = premier < PREMIER_JOUR ? PREMIER_JOUR : premier
    if (!depuis.has(c.devise) || debut < (depuis.get(c.devise) as string)) depuis.set(c.devise, debut)
  }
  if (depuis.size === 0) return 0

  // Les jours déjà connus, par devise.
  const connus = new Map<string, Set<string>>()
  for (const devise of depuis.keys()) {
    const jours = new Set<string>()
    for (let de = 0; ; de += 1000) {
      const { data } = await admin.from('meta_taux').select('jour').eq('devise', devise).order('jour').range(de, de + 999)
      for (const l of (data ?? []) as { jour: string }[]) jours.add(l.jour)
      if ((data ?? []).length < 1000) break
    }
    connus.set(devise, jours)
  }

  // Les jours à lire : ceux où au moins une devise manque, du plus récent au plus ancien.
  const aLire: string[] = []
  const plusAncien = [...depuis.values()].sort()[0]
  for (let jour = aujourdhui(); jour >= plusAncien; jour = ajouterJours(jour, -1)) {
    if ([...depuis.entries()].some(([devise, debut]) => jour >= debut && !connus.get(devise)?.has(jour))) aLire.push(jour)
  }

  let ajoutes = 0
  for (let i = 0; i < aLire.length && Date.now() < fin; i += 8) {
    const lot = aLire.slice(i, i + 8)
    const lus = await Promise.all(lot.map(async (jour) => ({ jour, usd: await lireJour(jour) })))
    const lignes = lus.flatMap(({ jour, usd }) =>
      !usd
        ? []
        : [...depuis.entries()]
            .filter(([devise, debut]) => jour >= debut && !connus.get(devise)?.has(jour) && usd[devise.toLowerCase()] > 0)
            .map(([devise]) => ({ devise, jour, valeur_dollar: 1 / usd[devise.toLowerCase()] })),
    )
    if (lignes.length) {
      const { error } = await admin.from('meta_taux').upsert(lignes, { onConflict: 'devise,jour', ignoreDuplicates: true })
      if (!error) ajoutes += lignes.length
    }
  }
  return ajoutes
}

// Le dernier taux connu de chaque devise : « 1 roupie = 0,0118 $ » le jour dit.
export type DernierTaux = { devise: string; jour: string; valeur_dollar: number; mien?: boolean }
export async function derniersTaux(devises: string[]): Promise<Map<string, DernierTaux>> {
  const admin = await createClient()
  const sortie = new Map<string, DernierTaux>()
  await Promise.all(
    [...new Set(devises)].map(async (devise) => {
      const { data } = await admin.from('meta_taux').select('devise,jour,valeur_dollar').eq('devise', devise).order('jour', { ascending: false }).limit(1).maybeSingle()
      if (data) sortie.set(devise, { ...(data as DernierTaux), valeur_dollar: Number((data as DernierTaux).valeur_dollar) })
    }),
  )
  return sortie
}

// Mes taux à moi, par période : ils passent avant le taux du marché, du jour « depuis » jusqu'à la période suivante.
export type PeriodeTaux = { devise: string; depuis: string; valeur_dollar: number }
export async function listerPeriodesTaux(): Promise<PeriodeTaux[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('meta_taux_periodes').select('devise,depuis,valeur_dollar').order('devise').order('depuis', { ascending: false })
  if (error) throw new Error(`Lecture de tes taux : ${error.message}`)
  return (data as PeriodeTaux[]).map((p) => ({ ...p, valeur_dollar: Number(p.valeur_dollar) }))
}
