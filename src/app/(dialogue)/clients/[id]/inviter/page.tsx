import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormInviter } from '@/components/FormInviter'
import { lireClient, lireEspace, lireProfil } from '@/lib/donnees'
import { adminPret } from '@/lib/supabase/admin'

export const metadata: Metadata = { title: 'Inviter dans son espace' }

// Inviter un client dans son espace, ou lui renvoyer un lien.
export default async function InviterClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [client, espace, profil] = await Promise.all([lireClient(id), lireEspace(id), lireProfil()])
  // Un client d’agence ne se modifie pas ici et ne reçoit pas d’invitation : il ne voit pas Rubis.
  if (!client || client.agence_id) notFound()
  return (
    <FormInviter
      client={{ id: client.id, nom: client.nom, email: client.email }}
      compte={espace?.email ?? null}
      cle={adminPret()}
      agence={profil.nom}
      retour={`/clients/${client.id}`}
    />
  )
}
