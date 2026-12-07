import type { Metadata } from 'next'
import { FormConnexion } from '@/components/FormsAcces'
import { BaseAbsente } from '@/components/ui'
import { basePrete } from '@/lib/supabase/config'

export const metadata: Metadata = { title: 'Connexion' }

// La porte de l'agence : elle parle d'abord aux clients qui entrent dans leur espace.
export default function Connexion() {
  return (
    <>
      <div className="acces-titre">
        <span className="acces-sur">Espace client</span>
        <h1>
          Vos campagnes.
          <br />
          Vos résultats.
          <br />
          En clair.
        </h1>
        <p>Suivez vos campagnes, leurs résultats, vos créatifs, vos bons de commande et vos factures, au même endroit.</p>
      </div>
      {basePrete() ? <FormConnexion /> : <BaseAbsente />}
      <p className="acces-aide">Pas encore d’accès ? Votre invitation arrive par e-mail.</p>
    </>
  )
}
