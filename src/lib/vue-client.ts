import { cookies } from 'next/headers'
import { cache } from 'react'
import { lireChoix, type ChoixColonnes } from './colonnes-client'

// La vue client (onglet « Vue client » de sa fiche, maquette validée le 17/12/2026). Pendant l'affichage d'une page
// /apercu/<client>/…, les lectures de l'espace lisent ce client, pour moi, par la fonction espace_vue de la base, qui vérifie
// que ce client est à moi. L'état ne vaut que pour un affichage (cache de React : une requête).
const etat = cache((): { client: string } => ({ client: '' }))

export const definirVue = (client: string) => {
  etat().client = client
}
export const clientVu = () => etat().client

// Une adresse de son espace, dans la vue : /espace/ads devient /apercu/<client>/ads.
export const cheminEspace = (chemin: string) => {
  const client = clientVu()
  return client ? chemin.replace(/^\/espace/, `/apercu/${client}`) : chemin
}

// Les colonnes que je choisis dans la vue client d'une fiche : pour mon regard seulement, dans un témoin de mon navigateur
// qui ne vaut que pour la vue de ce client. Rien ne s'enregistre chez le client : il garde son propre choix.
export const temoinColonnesVue = (client: string) => `rubis_vue_colonnes_${client}`
export async function colonnesDeLaVue(): Promise<ChoixColonnes | null> {
  const client = clientVu()
  if (!client) return null
  const valeur = (await cookies()).get(temoinColonnesVue(client))?.value
  if (!valeur) return null
  try {
    return lireChoix(JSON.parse(valeur))
  } catch {
    return null
  }
}
