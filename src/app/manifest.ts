import type { MetadataRoute } from 'next'

// Rubis s'installe sur le téléphone : icône sur l'écran d'accueil, ouverture en plein écran sur le tableau de bord.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Rubis',
    short_name: 'Rubis',
    description: 'Devis, factures et paiements',
    lang: 'fr',
    start_url: '/tableau-de-bord',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f1f1f4',
    theme_color: '#f1f1f4',
    icons: [
      { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
