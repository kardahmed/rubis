import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormTransfert } from '@/components/FormTransfert'
import { lireProfil } from '@/lib/donnees'
import { lireClientLlc } from '@/lib/donnees-llc'
import { apercuVersAe } from '@/lib/donnees-transferts'

export const metadata: Metadata = { title: 'Transférer vers l’auto-entreprise' }

export default async function TransfererVersAe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [client, apercu, profil] = await Promise.all([lireClientLlc(id), apercuVersAe(id), lireProfil()])
  if (!client) notFound()
  const reprises = [client.numero_fiscal && `Numéro fiscal ${client.numero_fiscal} en NIF`, client.adresse && 'Son adresse', client.email && 'Son e-mail'].filter(Boolean) as string[]
  return <FormTransfert sens="vers_ae" id={client.id} nom={client.nom} apercu={apercu} devise={client.devise} tauxDollar={profil.taux_dollar} reprises={reprises} retour={`/llc/clients/${client.id}`} />
}
