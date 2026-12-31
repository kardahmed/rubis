import { renderToBuffer } from '@react-pdf/renderer'
import { lireClientLlc, lireFactureLlc, lireLlc } from '@/lib/donnees-llc'
import { factureLlcPdf } from '@/lib/pdf-llc'

// L'avoir d'une facture de la LLC en PDF, en anglais (31/12/2026) : « Credit Note », la facture qu'il annule et son montant.
export async function GET(_: Request, { params }: { params: Promise<{ id: string; avoir: string }> }) {
  const { id, avoir: avoirId } = await params
  const [facture, llc] = await Promise.all([lireFactureLlc(id), lireLlc()])
  const avoir = facture?.avoirs?.find((a) => a.id === avoirId)
  if (!facture || !avoir) return new Response('Avoir introuvable', { status: 404 })
  const client = await lireClientLlc(facture.client_id)
  const document = {
    ...facture,
    numero: avoir.numero,
    date: avoir.date,
    echeance: avoir.date,
    objet: `Credit note for invoice ${facture.numero ?? ''}`,
    remise_type: null,
    remise_valeur: 0,
    lignes: [{ designation: `Credit on invoice ${facture.numero ?? ''}`, detail: avoir.motif, quantite: 1, prix: avoir.montant }],
    paiements: [],
    paye: 0,
  }
  const pdf = await renderToBuffer(factureLlcPdf(document, llc, client, 'credit'))
  const nom = `Credit Note ${avoir.numero}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
