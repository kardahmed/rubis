import { renderToBuffer } from '@react-pdf/renderer'
import { lireClient, lireDevis, lireProfil, lireVersionDevis, versionActuelleDevis } from '@/lib/donnees'
import { logoPourPdf } from '@/lib/fichiers'
import { devisPdf } from '@/lib/pdf-devis'
import { devisDeLaVersion } from '@/lib/versions'

// Le devis en PDF, au nom de l'auto-entrepreneur. Avec ?version=2 : la version 2 telle qu'elle est partie chez le client.
// Sans : le devis tel qu'il est enregistré, avec le numéro de la version qu'il deviendra s'il change.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const demandee = new URL(request.url).searchParams.get('version')
  const numero = demandee === null ? null : Number(demandee)
  if (numero !== null && (!Number.isInteger(numero) || numero < 1)) return new Response('Version introuvable', { status: 404 })

  const [lu, profil, contenu, actuelle] = await Promise.all([
    lireDevis(id),
    lireProfil(),
    numero === null ? Promise.resolve(null) : lireVersionDevis(id, numero),
    numero === null ? versionActuelleDevis(id) : Promise.resolve(null),
  ])
  if (!lu) return new Response('Devis introuvable', { status: 404 })
  if (numero !== null && !contenu) return new Response('Version introuvable', { status: 404 })
  const devis = contenu ? devisDeLaVersion(lu, contenu) : lu
  const version = numero ?? actuelle
  const [client, logo] = await Promise.all([lireClient(devis.client_id), logoPourPdf(profil.logo)])

  const pdf = await renderToBuffer(devisPdf(devis, client, profil, logo, version))
  const nom = `Devis ${devis.numero}${version && version > 1 ? ` version ${version}` : ''}`.replace(/[^\w\- ]+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
