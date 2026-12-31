import { renderToBuffer } from '@react-pdf/renderer'
import { lireBudgetLlc, lireClientLlc, lireLlc } from '@/lib/donnees-llc'
import { commissionBudgetLlc } from '@/lib/llc'
import { factureLlcPdf } from '@/lib/pdf-llc'

const pct = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`

// Le bon de commande d'un budget Ads de la LLC en PDF, en anglais (31/12/2026) : le budget pub et la commission.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [budget, llc] = await Promise.all([lireBudgetLlc(id), lireLlc()])
  if (!budget || budget.genre !== 'bc') return new Response('Bon de commande introuvable', { status: 404 })
  const client = await lireClientLlc(budget.client_id)
  const commission = commissionBudgetLlc(budget)
  const lignes = [
    { designation: 'Advertising budget', detail: 'Paid media on Meta and other ad platforms', quantite: 1, prix: budget.budget },
    ...(commission > 0 ? [{ designation: 'Management fee', detail: `${pct(budget.commission_pct)} of the advertising budget`, quantite: 1, prix: commission }] : []),
  ]
  const commande = {
    id: budget.id,
    client_id: budget.client_id,
    statut: 'validee' as const,
    numero: budget.numero,
    date: budget.date,
    echeance: budget.date,
    devise: budget.devise,
    paiement: 'virement' as const,
    lien_stripe: '',
    objet: 'Advertising budget',
    remise_type: null,
    remise_valeur: 0,
    projet_id: null,
    created_at: budget.date,
    lignes,
    client_nom: client?.nom ?? '',
    client_pays: client?.pays ?? '',
    paiements: [],
    paye: 0,
  }
  const pdf = await renderToBuffer(factureLlcPdf(commande, llc, client, 'order'))
  const nom = `Purchase Order ${budget.numero ?? ''}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
