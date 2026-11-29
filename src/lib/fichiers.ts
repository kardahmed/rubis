// Casier privé des fichiers joints : image d'un chèque, reçu signé, avis de virement, logo.
// Chaque fichier est rangé dans le dossier de son propriétaire, qui est le seul à pouvoir le lire.
import { utilisateur, type createClient } from './supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

export const CASIER = 'justificatifs'
export const TAILLE_MAX = 4 * 1024 * 1024

export type Format = { type: string; extension: string }

// Le type est lu dans le contenu du fichier, pas dans son nom : seuls JPEG, PNG, WebP et PDF sont acceptés.
export function formatFichier(o: Uint8Array): Format | null {
  const debut = (...codes: number[]) => codes.every((c, i) => o[i] === c)
  if (debut(0xff, 0xd8, 0xff)) return { type: 'image/jpeg', extension: 'jpg' }
  if (debut(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { type: 'image/png', extension: 'png' }
  if (debut(0x52, 0x49, 0x46, 0x46) && o[8] === 0x57 && o[9] === 0x45 && o[10] === 0x42 && o[11] === 0x50) return { type: 'image/webp', extension: 'webp' }
  if (debut(0x25, 0x50, 0x44, 0x46, 0x2d)) return { type: 'application/pdf', extension: 'pdf' }
  return null
}

export const estAMoi = (chemin: string, moi: string) => chemin.startsWith(`${moi}/`) && !chemin.includes('..')

// Lit le fichier d'un formulaire et vérifie sa taille et son format.
export async function lireEnvoi(v: FormDataEntryValue | null): Promise<{ octets: Uint8Array; format: Format } | { erreur: string }> {
  if (!(v instanceof File) || v.size === 0) return { erreur: 'Choisis une image ou un PDF.' }
  if (v.size > TAILLE_MAX) return { erreur: 'Ce fichier dépasse 4 Mo. Choisis-en un plus léger.' }
  const octets = new Uint8Array(await v.arrayBuffer())
  const format = formatFichier(octets)
  if (!format) return { erreur: 'Ce format n’est pas accepté. Utilise une image JPEG, PNG ou WebP, ou un PDF.' }
  return { octets, format }
}

// Range un fichier dans le casier et rend son chemin, ou null si le dépôt a échoué.
export async function deposer(supabase: Client, moi: string, dossier: 'paiements' | 'logo', octets: Uint8Array, format: Format) {
  const chemin = `${moi}/${dossier}/${crypto.randomUUID()}.${format.extension}`
  const { error } = await supabase.storage.from(CASIER).upload(chemin, octets, { contentType: format.type, upsert: false })
  return error ? null : chemin
}

export async function retirer(supabase: Client, moi: string, chemin: string) {
  if (chemin && estAMoi(chemin, moi)) await supabase.storage.from(CASIER).remove([chemin])
}

export async function telecharger(supabase: Client, chemin: string): Promise<{ octets: Uint8Array; format: Format } | null> {
  const { data, error } = await supabase.storage.from(CASIER).download(chemin)
  if (error || !data) return null
  const octets = new Uint8Array(await data.arrayBuffer())
  const format = formatFichier(octets)
  return format ? { octets, format } : null
}

// Réponse HTTP qui affiche le fichier dans le navigateur.
export const reponseFichier = (f: { octets: Uint8Array; format: Format }) =>
  new Response(f.octets as BodyInit, {
    headers: {
      'Content-Type': f.format.type,
      'Content-Disposition': 'inline',
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })

// Le logo de « Mes informations », prêt pour un PDF (adresse « data: »), ou rien s'il n'y en a pas.
export async function logoPourPdf(chemin: string): Promise<string | undefined> {
  if (!chemin) return undefined
  const { supabase, id: moi } = await utilisateur()
  if (!moi || !estAMoi(chemin, moi)) return undefined
  const fichier = await telecharger(supabase, chemin)
  if (!fichier || (fichier.format.type !== 'image/png' && fichier.format.type !== 'image/jpeg')) return undefined
  return `data:${fichier.format.type};base64,${Buffer.from(fichier.octets).toString('base64')}`
}
