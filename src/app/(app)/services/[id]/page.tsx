import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormService } from '@/components/FormService'
import { lireProfil, lireService, listerServices } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Fiche service' }

export default async function FicheService({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [service, profil, services] = await Promise.all([lireService(id), lireProfil(), listerServices()])
  if (!service) notFound()
  return <FormService service={service} activites={profil.activites} codes={services.filter((s) => s.id !== service.id).map((s) => s.code)} />
}
