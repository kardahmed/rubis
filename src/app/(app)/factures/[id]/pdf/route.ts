import { renderToBuffer } from '@react-pdf/renderer'
import { pdfFacture } from '@/lib/documents'
import { lireClient, lireFacture, lireProfil } from '@/lib/donnees'
import { logoPourPdf } from '@/lib/fichiers'
import { documentPdf } from '@/lib/pdf'

// La facture en PDF, avec les règlements reçus et le reste à payer.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, profil] = await Promise.all([lireFacture(id), lireProfil()])
  if (!facture) return new Response('Facture introuvable', { status: 404 })
  if (facture.statut !== 'validee') return new Response('Un brouillon n’a pas de PDF : valide d’abord la facture.', { status: 404 })
  const [client, logo] = await Promise.all([lireClient(facture.client_id), logoPourPdf(profil.logo)])

  const pdf = await renderToBuffer(documentPdf(pdfFacture(facture, client, profil, logo)))
  const nom = `Facture ${facture.numero}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
