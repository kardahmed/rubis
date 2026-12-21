import { adminClient, adminPret } from './supabase/admin'
import { CASIER, formatFichier } from './fichiers'
import type { Emetteur, MonEspace, SocieteEspace } from './espace-client'
import type { Client, Profil } from './types'

// Ce qu'il faut pour fabriquer, côté serveur, le PDF d'un devis ou d'une facture demandé par un client :
// mes coordonnées (celles qui figurent sur le document), sa fiche, et mon logo.

// Mes informations, réduites à ce que le PDF écrit. Le reste de « Mes informations » ne sort jamais de la base.
export const profilPourPdf = (e: Emetteur) => e as unknown as Profil

// La société du document (un espace de groupe : celle du devis ou de la facture), sinon le client de l'espace.
export const clientPourPdf = (c: MonEspace['client'] | SocieteEspace, mode: Client['mode_paiement']) => ({ ...c, mode_paiement: mode }) as unknown as Client

// Mon logo, prêt pour un PDF. Il est dans mon casier privé : le serveur le lit avec la clé secrète, s'il y en a une.
export async function logoPourClient(chemin: string): Promise<string | undefined> {
  if (!chemin || !adminPret() || !/^[0-9a-f-]{36}\/logo\/[\w.-]+$/i.test(chemin)) return undefined
  const { data, error } = await adminClient().storage.from(CASIER).download(chemin)
  if (error || !data) return undefined
  const octets = new Uint8Array(await data.arrayBuffer())
  const format = formatFichier(octets)
  if (!format || (format.type !== 'image/png' && format.type !== 'image/jpeg')) return undefined
  return `data:${format.type};base64,${Buffer.from(octets).toString('base64')}`
}

export const reponsePdf = (pdf: Uint8Array | Buffer, nom: string) =>
  new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom.replace(/[^\w\- ]+/g, ' ').trim()}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
