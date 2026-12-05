import type { Metadata } from 'next'
import { FormVerse } from '@/components/FormsTresorerieLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireTresorerieLlc } from '@/lib/donnees-llc'
import { lireTresorerie } from '@/lib/donnees-tresorerie'
import { etatCompte } from '@/lib/tresorerie'
import { etatCompteLlc } from '@/lib/tresorerie-llc'

export const metadata: Metadata = { title: 'La LLC te verse' }

// « La LLC te verse » : ses comptes en dollars ou en euros, avec leur argent du travail, pour l'encadré « Après ce versement ».
export default async function Verse() {
  const [t, toi] = await Promise.all([lireTresorerieLlc(), lireTresorerie()])
  const argent = Object.fromEntries(t.comptes.map((c) => [c.id, etatCompteLlc(c, t.mouvements, t.reglements, t.soldes).travail]))
  const tesComptes = toi.comptes.filter((c) => c.genre === 'banque' && c.devise !== 'DZD').map((c) => ({ id: c.id, nom: c.nom, devise: c.devise }))
  const travailToi = Object.fromEntries(toi.comptes.map((c) => [c.id, etatCompte(c, toi.mouvements, toi.paiements, toi.soldes).travail]))
  return <FormVerse comptes={t.comptes} argent={argent} tesComptes={tesComptes} travailToi={travailToi} jour={aujourdhui()} />
}
