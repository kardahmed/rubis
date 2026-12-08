// Trésorerie de la LLC (partie 3, lot 3) : la carte d'un compte, avec l'argent de la LLC, le solde de la banque et l'écart.
import Link from 'next/link'
import { montantLlc } from '@/lib/llc'
import type { EtatCompte } from '@/lib/tresorerie'
import type { CompteLlc } from '@/lib/tresorerie-llc'
import { quandReleve } from './tresorerie'

function Ligne({ label, valeur, note }: { label: string; valeur: string; note?: string }) {
  return (
    <div className="cle-valeur">
      <span>{label}</span>
      <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
        <span className="chiffre">{valeur}</span>
        {note && (
          <span className="petit" style={{ fontWeight: 400 }}>
            {note}
          </span>
        )}
      </span>
    </div>
  )
}

export const sousCompteLlc = (c: CompteLlc) => (c.genre === 'especes' ? `Liquide, ${c.devise === 'EUR' ? 'en euros' : 'en dollars'}` : c.genre === 'stripe' ? `Paiements par carte, ${c.devise === 'EUR' ? 'en euros' : 'en dollars'}` : [c.banque, c.devise === 'EUR' ? 'en euros' : 'en dollars'].filter(Boolean).join(', '))

export function CarteCompteLlc({ compte, etat }: { compte: CompteLlc; etat: EtatCompte }) {
  const m = (n: number) => montantLlc(n, compte.devise)
  const stripe = compte.genre === 'stripe'
  return (
    <article className="bloc pile" style={{ padding: '20px 22px 10px', gap: 12 }}>
      <div className="deux-lignes">
        <span className="fort">{compte.nom}</span>
        <span className="petit">{sousCompteLlc(compte)}</span>
      </div>
      <Ligne label="Argent de la LLC" valeur={m(etat.travail)} />
      <Ligne label={stripe ? 'Solde chez Stripe' : 'Solde de la banque'} valeur={m(etat.banque)} note={quandReleve(etat)} />
      <div className="trait" />
      <Ligne label="Écart" valeur={m(etat.aToi)} />
      <div className="ligne" style={{ gap: 20, flexWrap: 'wrap' }}>
        <Link href={`/llc/tresorerie/${compte.id}`} className="lien-action">
          Voir le compte
        </Link>
        <Link href={`/llc/tresorerie/${compte.id}/solde`} className="lien-action">
          {stripe ? 'Mettre à jour le solde Stripe' : 'Mettre à jour le solde'}
        </Link>
      </div>
    </article>
  )
}
