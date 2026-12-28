import { renderToBuffer } from '@react-pdf/renderer'
import { aujourdhui } from '@/lib/calculs'
import { couvertureDesCampagnes } from '@/lib/couverture-meta'
import { couvertureTiktokDesCampagnes } from '@/lib/couverture-tiktok'
import { lireClient, lireProfil } from '@/lib/donnees'
import { lireAnalyseValidee, periodeAnalyse } from '@/lib/donnees-rapport-analyse'
import { logoPourPdf } from '@/lib/fichiers'
import { periodeDe } from '@/lib/periodes'
import { documentRapport } from '@/lib/pdf-rapport'
import { chiffresRapport, direPeriode, lireRapport } from '@/lib/rapport'
import { lirePagesRapport } from '@/lib/rapport-pages'

// Le rapport d'un client en PDF (onglet « Rapport », maquette validée le 17/12/2026), pour la période choisie ; avec l'analyse
// et les recommandations que j'ai validées pour elle (maquette validée le 27/12/2026).
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const client = await lireClient(id)
  if (!client) return new Response('Client introuvable', { status: 404 })
  const sp = new URL(request.url).searchParams
  const jour = aujourdhui()
  const periode = periodeDe(sp.get('periode') ?? '', sp.get('du') ?? undefined, sp.get('au') ?? undefined, jour)
  const [ads, profil, analyse] = await Promise.all([lireRapport(client.id, periode, jour), lireProfil(), lireAnalyseValidee(client.id, periode)])
  const ids = ads.campagnes.map((c) => c.id)
  // Avec les pages en plus (« Vos résultats », « Votre audience », « Vos créatifs », propositions validées le 27/12/2026) : le
  // même PDF que celui que le client télécharge depuis son espace.
  const [logo, meta, tiktok, pages] = await Promise.all([logoPourPdf(profil.logo), couvertureDesCampagnes(ids), couvertureTiktokDesCampagnes(ids), lirePagesRapport(ads, periode, 'client')])
  const texte = direPeriode(periode, jour)
  const pdf = await renderToBuffer(documentRapport({ client: client.nom, periode: texte, agence: profil.nom, logo, chiffres: chiffresRapport(ads, client.budget_ads === 'bc'), ads, jour, ensembles: { meta, tiktok }, analyse: analyse?.texte ? { texte: analyse.texte, periode: periodeAnalyse(analyse) } : null, pages }))
  const nom = `Rapport ${client.nom} ${texte}`.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom.normalize('NFD').replace(/[^\x20-\x7e]/g, '')}.pdf"; filename*=UTF-8''${encodeURIComponent(nom)}.pdf`,
      'Cache-Control': 'private, no-store',
    },
  })
}
