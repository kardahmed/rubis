import type { Metadata } from 'next'
import { FormClient } from '@/components/FormClient'
import { lireDemandeSite } from '@/lib/demandes-site'
import { listerGroupes } from '@/lib/donnees'
import { lectureActive } from '@/lib/lecture'

export const metadata: Metadata = { title: 'Nouveau client' }

export default async function NouveauClient({ searchParams }: { searchParams: Promise<{ groupe?: string | string[]; demande?: string | string[] }> }) {
  const { groupe, demande } = await searchParams
  // « Créer le client » depuis une demande du site : la fiche s'ouvre déjà remplie.
  const [lecture, groupes, d] = await Promise.all([lectureActive(), listerGroupes(), typeof demande === 'string' ? lireDemandeSite(demande) : null])
  return (
    <>
      <h1>Nouveau client</h1>
      <FormClient lecture={lecture} groupes={groupes} groupeInitial={Array.isArray(groupe) ? groupe[0] : groupe} demande={d ? { id: d.id, nom: d.societe || d.nom, contact: d.societe ? d.nom : '', telephone: d.telephone, email: d.email } : undefined} />
    </>
  )
}
