import { renderToBuffer } from '@react-pdf/renderer'
import { pdfDevis } from '@/lib/documents'
import { lireClient, lireDevis, lireProfil } from '@/lib/donnees'
import { logoPourPdf } from '@/lib/fichiers'
import { documentPdf } from '@/lib/pdf'

// Le devis en PDF, au nom de l'auto-entrepreneur.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const devis = await lireDevis(id)
  if (!devis) return new Response('Devis introuvable', { status: 404 })
  const [client, profil] = await Promise.all([lireClient(devis.client_id), lireProfil()])

  const logo = await logoPourPdf(profil.logo)

  const pdf = await renderToBuffer(documentPdf(pdfDevis(devis, client, profil, logo)))
  const nom = `Devis ${devis.numero}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
