import { renderToBuffer } from '@react-pdf/renderer'
import { pdfFacture } from '@/lib/documents'
import { lireEmetteur, lireMesFactures, lireMonEspace } from '@/lib/espace-client'
import { clientPourPdf, logoPourClient, profilPourPdf, reponsePdf } from '@/lib/espace-pdf'
import { documentPdf } from '@/lib/pdf'
import type { Facture } from '@/lib/types'

// Le PDF d'une de ses factures, demandé par le client depuis son espace.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, emetteur, mes] = await Promise.all([lireMonEspace(), lireEmetteur(), lireMesFactures()])
  const lue = mes.factures.find((f) => f.id === id)
  if (!espace || !emetteur || !lue) return new Response('Facture introuvable', { status: 404 })
  // Un espace de groupe : la facture est au nom de sa société.
  const societe = lue.societe ?? espace.client
  const facture = {
    ...lue,
    statut: 'validee',
    client_id: societe.id,
    client_nom: societe.nom,
    abonnement_id: null,
    created_at: lue.date,
    lignes: lue.lignes.map((l) => ({ ...l, service_id: null })),
    paiements: lue.paiements.map((p) => ({ ...p, facture_id: lue.id })),
    avoirs: lue.avoirs.map((a) => ({ ...a, id: a.numero, facture_id: lue.id, motif: '' })),
  } as unknown as Facture
  const logo = await logoPourClient(emetteur.logo)
  const pdf = await renderToBuffer(documentPdf(pdfFacture(facture, clientPourPdf(societe, lue.mode_paiement ?? lue.societe?.mode_paiement ?? mes.mode_paiement), profilPourPdf(emetteur), logo)))
  return reponsePdf(pdf, `Facture ${facture.numero ?? ''}`)
}
