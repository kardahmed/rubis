import { renderToBuffer } from '@react-pdf/renderer'
import { lireClientLlc, lireDevisLlc, lireLlc } from '@/lib/donnees-llc'
import { factureLlcPdf } from '@/lib/pdf-llc'

// Le devis de la LLC en PDF, en anglais (31/12/2026) : la page de ses factures, titrée « Quote ». Un brouillon porte « DRAFT ».
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [devis, llc] = await Promise.all([lireDevisLlc(id), lireLlc()])
  if (!devis) return new Response('Devis introuvable', { status: 404 })
  const client = await lireClientLlc(devis.client_id)
  const comme = {
    ...devis,
    statut: 'validee' as const,
    numero: devis.statut === 'brouillon' ? 'DRAFT' : devis.numero,
    echeance: devis.validite,
    paiement: 'virement' as const,
    lien_stripe: '',
    projet_id: null,
    paiements: [],
    paye: 0,
  }
  const pdf = await renderToBuffer(factureLlcPdf(comme, llc, client, 'quote'))
  const nom = `Quote ${devis.numero ?? 'draft'}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
