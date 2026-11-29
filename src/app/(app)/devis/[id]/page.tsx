import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditeurDevis } from '@/components/EditeurDevis'
import { Icone, classeBouton } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { lireDevis, lireProfil, listerClients, listerServices } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Devis' }

export default async function FicheDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [devis, clients, services, profil] = await Promise.all([lireDevis(id), listerClients(), listerServices(), lireProfil()])
  if (!devis) notFound()

  // « Créer la facture » : disponible dès que le devis est accepté, tant qu'il n'est pas facturé.
  const facturation = devis.facture_id ? (
    <div className="pile" style={{ gap: 8 }}>
      <Link href={`/factures/${devis.facture_id}`} className={classeBouton()}>
        <Icone nom="facture" />
        Voir la facture {devis.facture_numero}
      </Link>
    </div>
  ) : devis.statut === 'refuse' ? null : (
    <div className="pile" style={{ gap: 8 }}>
      {devis.statut === 'accepte' ? (
        <Link href={`/factures/nouvelle?devis=${devis.id}`} className={classeBouton('principal')}>
          <Icone nom="facture" />
          Créer la facture
        </Link>
      ) : (
        <button type="button" className={classeBouton()} disabled>
          <Icone nom="facture" />
          Créer la facture
        </button>
      )}
      <p className="petit">
        {devis.statut === 'accepte'
          ? 'La facture reprend les lignes du devis.'
          : 'Disponible dès que le devis est accepté. La facture reprend les lignes du devis.'}
      </p>
    </div>
  )

  return (
    <EditeurDevis
      key={devis.id}
      devis={devis}
      clients={clients}
      services={services}
      defauts={{ acompte_pct: profil.acompte_pct, validite_jours: profil.validite_jours, mention_tva: profil.mention_tva }}
      jour={aujourdhui()}
      facturation={facturation}
    />
  )
}
