import { redirect } from 'next/navigation'
import { lireMonEspace } from '@/lib/espace-client'

// L'entrée de l'espace : la première rubrique. « Mes clients » pour une agence, « Ads » pour les autres.
export default async function Espace() {
  const espace = await lireMonEspace()
  redirect(espace?.client.type === 'agence' ? '/espace/clients' : '/espace/ads')
}
