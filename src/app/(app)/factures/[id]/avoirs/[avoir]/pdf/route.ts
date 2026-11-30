import { renderToBuffer } from '@react-pdf/renderer'
import { pdfAvoir } from '@/lib/documents'
import { lireClient, lireFacture, lireProfil } from '@/lib/donnees'
import { logoPourPdf } from '@/lib/fichiers'
import { documentPdf } from '@/lib/pdf'

// L'avoir en PDF, avec la facture qu'il annule en tout ou en partie.
export async function GET(_: Request, { params }: { params: Promise<{ id: string; avoir: string }> }) {
  const { id, avoir: avoirId } = await params
  const [facture, profil] = await Promise.all([lireFacture(id), lireProfil()])
  const avoir = facture?.avoirs.find((a) => a.id === avoirId)
  if (!facture || !avoir) return new Response('Avoir introuvable', { status: 404 })
  const [client, logo] = await Promise.all([lireClient(facture.client_id), logoPourPdf(profil.logo)])

  const pdf = await renderToBuffer(documentPdf(pdfAvoir(avoir, facture, client, profil, logo)))
  const nom = `Avoir ${avoir.numero}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
