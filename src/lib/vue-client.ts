import { cache } from 'react'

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
