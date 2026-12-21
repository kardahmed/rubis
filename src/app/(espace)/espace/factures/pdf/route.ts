import { renderToBuffer } from '@react-pdf/renderer'
import { pdfFacture } from '@/lib/documents'
import { lireEmetteur, lireMesFactures, lireMonEspace } from '@/lib/espace-client'
import { clientPourPdf, logoPourClient, profilPourPdf, reponsePdf } from '@/lib/espace-pdf'
import { recueilPdf } from '@/lib/pdf'
import type { Facture } from '@/lib/types'

const MAXIMUM = 200

// Les factures d'une année en un seul PDF (proposition 10, maquette validée le 21/12/2026), pour la société choisie de son
// groupe ou pour toutes : pratique pour son comptable. Chaque facture garde sa page et le nom de sa société.
export async function GET(requete: Request) {
  const url = new URL(requete.url)
  const demandee = url.searchParams.get('annee') ?? ''
  const annee = /^\d{4}$/.test(demandee) ? demandee : new Date().toISOString().slice(0, 4)
  const societe = url.searchParams.get('societe') ?? ''
  const [espace, emetteur, mes] = await Promise.all([lireMonEspace(), lireEmetteur(), lireMesFactures()])
  if (!espace || !emetteur) return new Response('Espace introuvable', { status: 404 })
  const lues = mes.factures
    .filter((f) => f.date.startsWith(annee) && (!societe || (f.societe?.id ?? espace.client.id) === societe))
    .sort((a, b) => a.date.localeCompare(b.date) || a.numero.localeCompare(b.numero))
  if (!lues.length) return new Response(`Aucune facture en ${annee}.`, { status: 404 })
  if (lues.length > MAXIMUM) return new Response(`Plus de ${MAXIMUM} factures en ${annee} : choisissez une société.`, { status: 400 })
  const logo = await logoPourClient(emetteur.logo)
  const documents = lues.map((lue) => {
    const s = lue.societe ?? espace.client
    const facture = {
      ...lue,
      statut: 'validee',
      client_id: s.id,
      client_nom: s.nom,
      abonnement_id: null,
      created_at: lue.date,
      lignes: lue.lignes.map((l) => ({ ...l, service_id: null })),
      paiements: lue.paiements.map((p) => ({ ...p, facture_id: lue.id })),
      avoirs: lue.avoirs.map((a) => ({ ...a, id: a.numero, facture_id: lue.id, motif: '' })),
    } as unknown as Facture
    return pdfFacture(facture, clientPourPdf(s, lue.mode_paiement ?? lue.societe?.mode_paiement ?? mes.mode_paiement), profilPourPdf(emetteur), logo)
  })
  const nom = `Factures ${annee}${societe && lues[0].societe ? ` ${lues[0].societe.nom}` : ''}`
  const pdf = await renderToBuffer(recueilPdf(nom, documents))
  return reponsePdf(pdf, nom)
}
