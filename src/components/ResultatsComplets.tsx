import { connection } from 'next/server'
import type { MesAds } from '@/lib/espace-client'
import { ongletsDesPlateformes, type OngletResultats } from '@/lib/espace-resultats'
import { ResultatsOnglets } from './ResultatsOnglets'

// « Vos résultats » avec ses onglets Meta et TikTok (maquette validée le 24/12/2026). En attendant Meta et TikTok, la page
// montre les objectifs seuls (ResultatsOnglets avec le seul onglet Objectifs).
export async function ResultatsComplets({ ads, budget, titre, objectifs }: { ads: MesAds; budget: { id: string }; titre: string; objectifs: OngletResultats[] }) {
  // Au moment de la demande seulement : les personnes touchées sans doublon se lisent chez Meta et chez TikTok.
  await connection()
  const plateformes = await ongletsDesPlateformes(ads, budget)
  return <ResultatsOnglets titre={titre} onglets={[...objectifs, ...plateformes]} />
}
