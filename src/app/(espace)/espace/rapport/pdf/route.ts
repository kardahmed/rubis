import { aujourdhui } from '@/lib/calculs'
import { lireEmetteur, lireMesAds, lireMonEspace, societesDeLEspace } from '@/lib/espace-client'
import { logoPourClient } from '@/lib/espace-pdf'
import { periodeDe } from '@/lib/periodes'
import { pdfRapportEspace } from '@/lib/rapport-espace'

// Le rapport de ses campagnes, téléchargé depuis sa page Ads (maquettes validées par Ahmad le 27/12/2026) : le même PDF que
// celui de sa fiche, en dinars, à mon nom, pour la période choisie ; dans un groupe, pour la société choisie ou pour toutes.
export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams
  const [espace, toutes, emetteur] = await Promise.all([lireMonEspace(), lireMesAds(), lireEmetteur()])
  // Une agence télécharge le rapport de chacun de ses clients depuis sa page.
  if (!espace || espace.client.type === 'agence') return new Response('Espace introuvable', { status: 404 })
  const jour = aujourdhui()
  const periode = periodeDe(sp.get('periode') ?? '', sp.get('du') ?? undefined, sp.get('au') ?? undefined, jour)
  const societes = societesDeLEspace(espace)
  const choisie = societes.find((s) => s.id === sp.get('societe')) ?? null
  const ads = choisie ? { ...toutes, budgets: toutes.budgets.filter((b) => b.societe_id === choisie.id), campagnes: toutes.campagnes.filter((c) => c.societe_id === choisie.id) } : toutes
  return pdfRapportEspace({
    client: choisie?.nom ?? (societes.length > 1 && espace.groupe ? espace.groupe.nom : espace.client.nom),
    agence: emetteur?.nom || espace.agence?.nom || '',
    logo: await logoPourClient(emetteur?.logo ?? ''),
    bc: espace.client.budget_ads === 'bc',
    ads,
    societe: choisie?.id ?? null,
    periode,
    jour,
    pour: 'client',
  })
}
