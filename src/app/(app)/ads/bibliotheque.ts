'use server'

import { lireCampagne } from '@/lib/donnees'
import { jetonMeta } from '@/lib/donnees-meta'
import { mediasDuCompte, publicationsDeLaPage, publicationsInstagram, type ElementBiblio } from '@/lib/meta-medias'
import { utilisateur } from '@/lib/supabase/server'

export type PageBiblio = { id: string; nom: string; photo: string | null; instagram: string | null }

// La bibliothèque de Meta pour l'ad d'une campagne : le compte pub de la campagne, et les pages du client.
export async function lireBibliotheque(campagneId: string, onglet: 'compte' | 'page' | 'instagram', pageId?: string): Promise<{ elements: ElementBiblio[]; pages: PageBiblio[]; page: string | null; erreur?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { elements: [], pages: [], page: null, erreur: 'Reconnecte-toi.' }
  const campagne = await lireCampagne(campagneId)
  if (!campagne) return { elements: [], pages: [], page: null, erreur: 'Cette campagne est introuvable.' }
  const jeton = await jetonMeta(moi)
  if (!jeton) return { elements: [], pages: [], page: null, erreur: 'Meta n’est pas connecté : connecte-le dans Mes informations.' }
  const [{ data: compte }, { data: budget }] = await Promise.all([
    supabase.from('meta_comptes').select('id').eq('compte_pub_id', campagne.compte_id).maybeSingle(),
    supabase.from('budgets').select('client_id').eq('id', campagne.budget_id).maybeSingle(),
  ])
  const clientId = (budget as { client_id: string } | null)?.client_id ?? ''
  const { data: client } = await supabase.from('clients').select('agence_id').eq('id', clientId).maybeSingle()
  const agence = (client as { agence_id: string | null } | null)?.agence_id ?? null
  const { data: toutes } = await supabase.from('meta_pages').select('id,nom,photo,instagram,client_id').eq('donnee', true).order('nom')
  const pages = ((toutes ?? []) as (PageBiblio & { client_id: string | null })[])
    .filter((p) => p.client_id && (p.client_id === clientId || p.client_id === agence))
    .map(({ id, nom, photo, instagram }) => ({ id, nom, photo, instagram }))
  const choisie = (campagne as { meta_page_id?: string | null }).meta_page_id ?? null
  const page = pages.find((p) => p.id === pageId)?.id ?? (choisie && pages.some((p) => p.id === choisie) ? choisie : (pages[0]?.id ?? null))
  try {
    if (onglet === 'compte') {
      const id = (compte as { id: string } | null)?.id
      if (!id) return { elements: [], pages, page, erreur: 'Le compte pub de cette campagne n’est pas relié à Meta.' }
      return { elements: await mediasDuCompte(jeton, id), pages, page }
    }
    if (!page) return { elements: [], pages, page, erreur: 'Aucune page Facebook n’est rattachée à ce client : rattache-la dans Mes informations, Meta.' }
    return { elements: onglet === 'page' ? await publicationsDeLaPage(jeton, page) : await publicationsInstagram(jeton, page), pages, page }
  } catch (e) {
    return { elements: [], pages, page, erreur: `Meta répond : ${e instanceof Error ? e.message : 'pas de réponse'}` }
  }
}
