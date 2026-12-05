import { renderToBuffer } from '@react-pdf/renderer'
import { lireClientLlc, lireFactureLlc, lireLlc } from '@/lib/donnees-llc'
import { factureLlcPdf } from '@/lib/pdf-llc'

// La facture de la LLC en PDF, en anglais. Un brouillon n'en a pas.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, llc] = await Promise.all([lireFactureLlc(id), lireLlc()])
  if (!facture) return new Response('Facture introuvable', { status: 404 })
  if (facture.statut !== 'validee') return new Response('Un brouillon n’a pas de PDF : valide d’abord la facture.', { status: 404 })
  const client = await lireClientLlc(facture.client_id)
  const pdf = await renderToBuffer(factureLlcPdf(facture, llc, client))
  const nom = `Invoice ${facture.numero}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
