import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Fichiers joints (image d'un chèque, reçu signé, avis de virement, logo) : ils sont réduits dans le navigateur avant l'envoi.
    serverActions: { bodySizeLimit: "5mb" },
  },
};

export default nextConfig;
