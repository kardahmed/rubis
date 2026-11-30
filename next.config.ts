import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Une page déjà vue s'affiche tout de suite pendant 30 secondes (retour arrière, aller-retour dans le menu).
    // Chaque enregistrement vide ce cache : les chiffres affichés restent justes.
    staleTimes: { dynamic: 30 },
    // Fichiers joints (image d'un chèque, reçu signé, avis de virement, logo) : ils sont réduits dans le navigateur avant l'envoi.
    serverActions: { bodySizeLimit: "5mb" },
  },
};

export default nextConfig;
