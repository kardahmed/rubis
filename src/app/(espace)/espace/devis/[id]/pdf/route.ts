import { renderToBuffer } from '@react-pdf/renderer'
import { pdfDevis } from '@/lib/documents'
import { lireEmetteur, lireMesDevis, lireMonEspace } from '@/lib/espace-client'
import { clientPourPdf, logoPourClient, profilPourPdf, reponsePdf } from '@/lib/espace-pdf'
import { documentPdf } from '@/lib/pdf'
import type { Devis } from '@/lib/types'

// Le PDF d'un de ses devis, demandé par le client depuis son espace.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, emetteur, tous] = await Promise.all([lireMonEspace(), lireEmetteur(), lireMesDevis()])
  const lu = tous.find((d) => d.id === id)
  if (!espace || !emetteur || !lu) return new Response('Devis introuvable', { status: 404 })
  const devis = {
    ...lu,
    client_id: espace.client.id,
    client_nom: espace.client.nom,
    created_at: lu.date,
    lignes: lu.lignes.map((l) => ({ ...l, service_id: null })),
    annuels: lu.annuels.map((a) => ({ ...a, cout_an: 0 })),
  } as Devis
  const logo = await logoPourClient(emetteur.logo)
  const pdf = await renderToBuffer(documentPdf(pdfDevis(devis, clientPourPdf(espace.client, null), profilPourPdf(emetteur), logo)))
  return reponsePdf(pdf, `Devis ${devis.numero}`)
}
