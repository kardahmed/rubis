import { renderToBuffer } from '@react-pdf/renderer'
import { calculerLigne, estDate } from '@/lib/calculs'
import { pdfFacture } from '@/lib/documents'
import { lireDevis, lireProfil, societesDuGroupe } from '@/lib/donnees'
import { logoPourPdf } from '@/lib/fichiers'
import { lireMontant, texte } from '@/lib/format'
import { documentPdf } from '@/lib/pdf'
import type { Facture, ModePaiement } from '@/lib/types'

// Aperçu PDF de la facture qui va être émise depuis la fenêtre « Facturer » : rien n'est enregistré.
export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [devis, profil] = await Promise.all([lireDevis(id), lireProfil()])
  if (!devis) return new Response('Devis introuvable', { status: 404 })
  const q = new URL(requete.url).searchParams
  let lues: unknown[] = []
  try {
    const l: unknown = JSON.parse(q.get('lignes') ?? '[]')
    lues = Array.isArray(l) ? l.slice(0, 10) : []
  } catch {
    lues = []
  }
  // Seules les activités de la carte s'écrivent sur la facture.
  const lignes = lues
    .map((x) => (Array.isArray(x) ? x : []))
    .map(([nom, , montant]) => ({ carte: profil.activites.find((a) => a.nom === String(nom ?? '')), montant: lireMontant(String(montant ?? '')) }))
    .filter((l) => l.carte && l.montant > 0)
    .map((l, position) => ({
      id: String(position),
      position,
      ...calculerLigne({ designation: l.carte!.nom, description: l.carte!.code ? `Code activité ${l.carte!.code}` : '', quantite: 1, prix: l.montant }),
    }))
  const date = q.get('date') ?? ''
  const echeance = q.get('echeance') ?? ''
  const mode = (['virement', 'cheque', 'especes'] as const).find((m) => m === q.get('mode')) ?? null
  const total = lignes.reduce((s, l) => s + l.net, 0)
  const facture = {
    id: 'apercu',
    numero: 'APERÇU',
    statut: 'brouillon',
    tranche: null,
    tranches: null,
    client_id: devis.client_id,
    client_nom: devis.client_nom,
    devis_id: devis.id,
    devis_numero: devis.numero,
    abonnement_id: null,
    date: estDate(date) ? date : '',
    echeance: estDate(echeance) ? echeance : '',
    objet: texte(lignes.map((l) => l.designation).join(', '), 160),
    mention_tva: devis.mention_tva || profil.mention_tva,
    created_at: '',
    total,
    paye: 0,
    timbre: 0,
    reste: total,
    mode_paiement: mode as ModePaiement | null,
    projet_id: null,
    avoir: 0,
    lignes,
    paiements: [],
    avoirs: [],
  } as unknown as Facture
  // La société choisie dans la fenêtre, si elle est du groupe du client ; sinon celle du devis.
  const [societes, logo] = await Promise.all([societesDuGroupe(devis.client_id), logoPourPdf(profil.logo)])
  const client = societes.find((c) => c.id === q.get('client')) ?? societes[0] ?? null
  facture.client_id = client?.id ?? devis.client_id
  facture.client_nom = client?.nom ?? devis.client_nom
  const pdf = await renderToBuffer(documentPdf(pdfFacture(facture, client, profil, logo)))
  return new Response(new Uint8Array(pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="Apercu facture.pdf"', 'Cache-Control': 'private, no-store' },
  })
}
