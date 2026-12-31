import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormTransfert } from '@/components/FormTransfert'
import { lireClient, lireProfil } from '@/lib/donnees'
import { apercuVersLlc } from '@/lib/donnees-transferts'

export const metadata: Metadata = { title: 'Transférer vers la LLC' }

export default async function TransfererVersLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [client, apercu, profil] = await Promise.all([lireClient(id), apercuVersLlc(id), lireProfil()])
  if (!client || client.type === 'agence') notFound()
  const reprises = [client.nif && `NIF ${client.nif} en numéro fiscal`, client.adresse && 'Son adresse', client.email && 'Son e-mail'].filter(Boolean) as string[]
  return <FormTransfert sens="vers_llc" id={client.id} nom={client.nom} apercu={apercu} tauxDollar={profil.taux_dollar} reprises={reprises} retour={`/clients/${client.id}?onglet=infos`} />
}
