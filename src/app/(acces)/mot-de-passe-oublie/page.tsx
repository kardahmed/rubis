import type { Metadata } from 'next'
import { FormMotDePasseOublie } from '@/components/FormsAcces'
import { BaseAbsente } from '@/components/ui'
import { basePrete } from '@/lib/supabase/config'

export const metadata: Metadata = { title: 'Mot de passe oublié' }

export default function MotDePasseOublie() {
  return (
    <>
      <div className="acces-titre">
        <h1>Mot de passe oublié</h1>
        <p>Saisis ton adresse e-mail pour recevoir un lien et choisir un nouveau mot de passe.</p>
      </div>
      {basePrete() ? <FormMotDePasseOublie /> : <BaseAbsente />}
    </>
  )
}
