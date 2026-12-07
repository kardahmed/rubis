import { rangerListeMeta } from './donnees-meta'
import { ErreurMeta, lireComptesMeta, lirePagesMeta } from './meta-api'

// Ce que Rubis lit chez Meta. Pour l'instant : la liste des comptes pub et des pages que la connexion donne.

export async function lireListeMeta(moi: string, jeton: string) {
  const comptes = await lireComptesMeta(jeton)
  // La liste des pages demande sa propre permission : si elle a été refusée, les comptes pub se lisent quand même.
  const pages = await lirePagesMeta(jeton).catch((e) => {
    if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    return null
  })
  await rangerListeMeta(moi, comptes, pages)
  return { comptes: comptes.length, pages: pages ? pages.length : null }
}
