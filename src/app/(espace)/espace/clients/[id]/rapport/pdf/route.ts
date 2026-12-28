import { aujourdhui } from '@/lib/calculs'
import { lireAdsClientAgence, lireClientAgence, lireMonEspace } from '@/lib/espace-client'
import { periodeDe } from '@/lib/periodes'
import { pdfRapportEspace } from '@/lib/rapport-espace'

// Le rapport d'un client de l'agence, téléchargé depuis sa page (maquettes validées par Ahmad le 27/12/2026) : le même PDF
// que celui de sa fiche, aux prix de ses bons de commande, au nom de l'agence (proposition validée : elle l'envoie à son
// client). Le propriétaire de l'agence pour tous ses clients, un project manager pour les siens : la base vérifie.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, fiche] = await Promise.all([lireMonEspace(), lireClientAgence(id)])
  if (!espace || espace.client.type !== 'agence' || !fiche) return new Response('Client introuvable', { status: 404 })
  const ads = await lireAdsClientAgence(fiche.client.id)
  const sp = new URL(request.url).searchParams
  const jour = aujourdhui()
  const periode = periodeDe(sp.get('periode') ?? '', sp.get('du') ?? undefined, sp.get('au') ?? undefined, jour)
  return pdfRapportEspace({ client: fiche.client.nom, agence: espace.client.nom, bc: fiche.client.budget_ads === 'bc', ads, societe: fiche.client.id, periode, jour, pour: 'agence' })
}
