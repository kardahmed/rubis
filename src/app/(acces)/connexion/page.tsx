import type { Metadata } from 'next'
import { FormConnexion } from '@/components/FormsAcces'
import { BaseAbsente } from '@/components/ui'
import { basePrete } from '@/lib/supabase/config'

export const metadata: Metadata = { title: 'Connexion' }

export default function Connexion() {
  return (
    <>
      <div className="acces-titre">
        <h1>Connexion</h1>
        <p>Devis, factures, paiements et abonnements clients au même endroit.</p>
      </div>
      {basePrete() ? <FormConnexion /> : <BaseAbsente />}
    </>
  )
}
