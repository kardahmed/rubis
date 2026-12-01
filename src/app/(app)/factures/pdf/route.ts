import { renderToBuffer } from '@react-pdf/renderer'
import { pdfFacture } from '@/lib/documents'
import { estIdentifiant, lireFacture, lireProfil, listerClients } from '@/lib/donnees'
import { logoPourPdf } from '@/lib/fichiers'
import { recueilPdf } from '@/lib/pdf'
import type { Facture } from '@/lib/types'

const MAXIMUM = 100

// Plusieurs factures dans un seul PDF, dans l'ordre de la liste, chacune sur sa page.
export async function GET(requete: Request) {
  const ids = [...new Set((new URL(requete.url).searchParams.get('ids') ?? '').split(',').filter(estIdentifiant))]
  if (!ids.length) return new Response('Aucune facture choisie.', { status: 400 })
  if (ids.length > MAXIMUM) return new Response(`Choisis au plus ${MAXIMUM} factures à la fois.`, { status: 400 })

  const [factures, profil, clients] = await Promise.all([Promise.all(ids.map(lireFacture)), lireProfil(), listerClients()])
  // Les brouillons n'ont pas de PDF : ils sont laissés de côté.
  const valides = factures.filter((f): f is Facture => f !== null && f.statut === 'validee')
  if (!valides.length) return new Response('Aucune facture validée parmi celles choisies.', { status: 404 })
  const logo = await logoPourPdf(profil.logo)
  const parId = new Map(clients.map((c) => [c.id, c]))

  const pdf = await renderToBuffer(
    recueilPdf(
      `Factures ${valides.map((f) => f.numero).join(', ')}`,
      valides.map((f) => pdfFacture(f, parId.get(f.client_id) ?? null, profil, logo)),
    ),
  )
  const numeros = valides.map((f) => f.numero ?? '').sort()
  const nom = (valides.length === 1 ? `Facture ${numeros[0]}` : `Factures ${numeros[0]} a ${numeros[numeros.length - 1].split('-').pop()}`).replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
