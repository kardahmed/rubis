import type { Metadata } from 'next'
import { FormAudience } from '@/components/FormAudience'
import { estIdentifiant } from '@/lib/donnees'
import { listerAudiences } from '@/lib/donnees-audiences'
import { jetonMeta } from '@/lib/donnees-meta'
import { lirePixelsMeta } from '@/lib/meta-audiences'
import { createClient, utilisateur } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Créer une audience' }

export default async function NouvelleAudience({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams
  const { id: moi } = await utilisateur()
  const [{ audiences, comptes, clients }, jeton, pages] = await Promise.all([
    listerAudiences(),
    moi ? jetonMeta(moi) : null,
    (await createClient()).from('meta_pages').select('id,nom').eq('donnee', true).order('nom'),
  ])
  // Les pixels de chaque compte, lus à l'instant chez Meta.
  const pixels: Record<string, { id: string; nom: string }[]> = {}
  if (jeton) {
    await Promise.all(
      comptes.map(async (c) => {
        try {
          pixels[c.id] = await lirePixelsMeta(jeton, c.id)
        } catch {
          pixels[c.id] = []
        }
      }),
    )
  }
  return (
    <FormAudience
        comptes={comptes.map((c) => ({ id: c.id, nom: c.nom }))}
        pixels={pixels}
        pages={(pages.data ?? []) as { id: string; nom: string }[]}
        audiences={audiences.map((a) => ({ id: a.id, compte_id: a.compte_id, nom: a.nom }))}
        clients={clients}
        client={client && estIdentifiant(client) ? client : ''}
      />
  )
}
