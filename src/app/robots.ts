import type { MetadataRoute } from 'next'

// Rien n'est fermé aux robots : les pages privées demandent une connexion, et les liens partagés disent déjà de ne pas les
// indexer. Le fichier existe pour Meta : avant de venir chercher le média d'une publication (envoi automatique,
// 31/12/2026), son robot lit ce fichier, qui ne doit pas renvoyer vers la page de connexion.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' } }
}
