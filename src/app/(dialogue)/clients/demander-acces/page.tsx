import type { Metadata } from 'next'
import { DemanderAcces } from '@/components/DemanderAcces'
import { partenaireDe } from '@/lib/acces'
import { ELEMENTS, messageAcces } from '@/lib/acces-clients'
import { lireClient, lireProfil, listerClients } from '@/lib/donnees'
import { bmDe, lireAccesClient } from '@/lib/donnees-acces'
import { lienWhatsApp } from '@/lib/espace'

export const metadata: Metadata = { title: 'Demander un accès' }

// Demander l'accès aux comptes d'un client : ce que je demande et mon message, puis le lien à lui envoyer.
export default async function Page({ searchParams }: { searchParams: Promise<{ client?: string | string[] }> }) {
  const { client: demande } = await searchParams
  const [trouve, profil] = await Promise.all([typeof demande === 'string' ? lireClient(demande) : null, lireProfil()])
  const client = trouve && trouve.type !== 'agence' && !trouve.agence_id ? trouve : null
  const [clients, acces] = await Promise.all([client ? [] : listerClients(), client ? lireAccesClient(client.id) : null])
  const tout = (p: string) => ELEMENTS[p].map(([e]) => `${p}/${e}`)
  // Au départ : ce qui est déjà demandé ; sinon les plateformes de sa fiche ; sinon Meta.
  const coches = acces?.elements.length ? acces.elements.map((e) => `${e.plateforme}/${e.element}`) : (client?.plateformes.length ? client.plateformes : ['Meta']).filter((p) => ELEMENTS[p]).flatMap(tout)
  const plateformes = Object.keys(ELEMENTS).filter((p) => ['Meta', 'TikTok', 'Google Ads'].includes(p) || coches.some((c) => c.startsWith(`${p}/`)))
  return (
    <DemanderAcces
      key={client?.id ?? ''}
      clients={clients.filter((c) => c.type !== 'agence' && !c.en_llc).map(({ id, nom }) => ({ id, nom }))}
      client={client && { id: client.id, nom: client.nom, email: client.email }}
      coches={coches}
      plateformes={plateformes}
      message={acces?.lien?.message || messageAcces(client?.contact ?? '')}
      whatsapp={lienWhatsApp(client?.telephone)}
      manquent={plateformes.filter((p) => (p === 'Meta' ? !bmDe(profil.partenaires) : !partenaireDe(profil.partenaires, p).id))}
      retour={client ? `/clients/${client.id}?onglet=acces` : '/clients?onglet=acces'}
    />
  )
}
