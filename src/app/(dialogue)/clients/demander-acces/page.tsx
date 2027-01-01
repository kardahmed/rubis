import type { Metadata } from 'next'
import { DemanderAcces } from '@/components/DemanderAcces'
import { partenaireDe } from '@/lib/acces'
import { ELEMENTS, messageAcces } from '@/lib/acces-clients'
import { lireProfil, listerClients, listerGroupes } from '@/lib/donnees'
import { bmDe, ficheAcces, lireAccesClient } from '@/lib/donnees-acces'
import { lienWhatsApp } from '@/lib/espace'

export const metadata: Metadata = { title: 'Demander un accès' }

// Demander l'accès aux comptes d'un client : ce que je demande et mon message, puis le lien à lui envoyer.
export default async function Page({ searchParams }: { searchParams: Promise<{ client?: string | string[] }> }) {
  const { client: demande } = await searchParams
  const [trouve, profil] = await Promise.all([typeof demande === 'string' ? ficheAcces(demande) : null, lireProfil()])
  const fiche = trouve && trouve.client.type !== 'agence' && !trouve.client.agence_id ? trouve : null
  const client = fiche?.client ?? null
  const [clients, groupes, acces] = await Promise.all([client ? [] : listerClients(), client ? [] : listerGroupes(), client ? lireAccesClient(client.id) : null])
  const tout = (p: string) => ELEMENTS[p].map(([e]) => `${p}/${e}`)
  // Au départ : ce qui est déjà demandé ; sinon les plateformes de sa fiche ; sinon Meta.
  const coches = acces?.elements.length ? acces.elements.map((e) => `${e.plateforme}/${e.element}`) : (client?.plateformes.length ? client.plateformes : ['Meta']).filter((p) => ELEMENTS[p]).flatMap(tout)
  const plateformes = Object.keys(ELEMENTS).filter((p) => ['Meta', 'TikTok', 'Google Ads'].includes(p) || coches.some((c) => c.startsWith(`${p}/`)))
  // Un groupe se choisit une seule fois, en son nom ; une société seule, au sien.
  const miens = clients.filter((c) => c.type !== 'agence' && !c.en_llc)
  const aDemander = [
    ...groupes.flatMap((g) => miens.filter((c) => c.groupe_id === g.id).slice(0, 1).map((c) => ({ id: c.id, nom: g.nom }))),
    ...miens.filter((c) => !groupes.some((g) => g.id === c.groupe_id)).map(({ id, nom }) => ({ id, nom })),
  ].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  return (
    <DemanderAcces
      key={client?.id ?? ''}
      clients={aDemander}
      client={fiche && { id: fiche.client.id, nom: fiche.nom, email: fiche.email }}
      coches={coches}
      plateformes={plateformes}
      message={acces?.lien?.message || messageAcces(fiche?.contact ?? '')}
      whatsapp={lienWhatsApp(fiche?.telephone)}
      manquent={plateformes.filter((p) => (p === 'Meta' ? !bmDe(profil.partenaires) : !partenaireDe(profil.partenaires, p).id))}
      retour={client ? `/clients/${client.id}?onglet=acces` : '/clients?onglet=acces'}
    />
  )
}
