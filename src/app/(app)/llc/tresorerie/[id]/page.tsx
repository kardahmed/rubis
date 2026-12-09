import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { quandReleve } from '@/components/tresorerie'
import { sousCompteLlc } from '@/components/tresorerie-llc'
import { Entete, LienBouton, Tuiles } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireTresorerieLlc } from '@/lib/donnees-llc'
import { montantLlc } from '@/lib/llc'
import { lignesDuCompte } from '@/lib/tresorerie'
import { argentAu, etatCompteLlc, lignesLlc } from '@/lib/tresorerie-llc'

export const metadata: Metadata = { title: 'Compte de la LLC' }

// La page d'un compte de la LLC : ses deux chiffres, ses mouvements, et les soldes recopiés.
export default async function CompteLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const t = await lireTresorerieLlc()
  const compte = t.comptes.find((c) => c.id === id)
  if (!compte) notFound()
  const etat = etatCompteLlc(compte, t.mouvements, t.reglements, t.soldes)
  const m = (n: number) => montantLlc(n, compte.devise)
  const stripe = compte.genre === 'stripe'
  const lignes = lignesDuCompte({ ...compte, genre: 'banque', principal: false, numero: '' }, lignesLlc(t.comptes, t.mouvements, t.reglements, t.tesComptes), etat.travail)
  const soldes = t.soldes
    .filter((s) => s.compte_id === compte.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
    .map((s) => ({ id: s.id, date: s.date, solde: s.montant, argent: argentAu(compte, t.mouvements, t.reglements, s.date) }))
  const nomSolde = stripe ? 'Solde chez Stripe' : 'Solde de la banque'

  return (
    <>
      <Entete
        retour={{ href: '/llc/tresorerie', label: 'Trésorerie' }}
        titre={compte.nom}
        sous={`${sousCompteLlc(compte)}.`}
        actions={
          <>
            <LienBouton href={`/llc/tresorerie/${compte.id}/modifier`} icone="crayon">
              Modifier le compte
            </LienBouton>
            <LienBouton href={`/llc/tresorerie/${compte.id}/solde`}>Mettre à jour le solde</LienBouton>
            <LienBouton href="/llc/tresorerie/mouvement" genre="principal" icone="plus">
              Nouveau mouvement
            </LienBouton>
          </>
        }
      />
      <Tuiles
        chiffres={[
          { label: 'Argent de la LLC', valeur: m(etat.travail), note: 'Ce que Rubis suit sur ce compte' },
          { label: nomSolde, valeur: m(etat.banque), note: `${quandReleve(etat).replace(/^./, (x) => x.toUpperCase())}${etat.depuis ? ', plus les mouvements notés depuis' : etat.auDepart ? ', au départ' : ', mis à jour par toi'}` },
          { label: 'Écart', valeur: m(etat.aToi), note: 'Ce que Rubis n’a pas encore noté' },
        ]}
      />
      <section className="pile">
        <h2>Mouvements du compte</h2>
        <div className="tableau bloc">
          <table style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: 110 }}>
                  Date
                </th>
                <th scope="col">Mouvement</th>
                <th scope="col" className="num">
                  Entrée
                </th>
                <th scope="col" className="num">
                  Sortie
                </th>
                <th scope="col" className="num">
                  Argent de la LLC après
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map(({ l, entre, sort, apres }) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateFr(l.date)}</td>
                  <td>
                    <div className="deux-lignes">
                      <span className="fort">{l.titre}</span>
                      <span className="petit">{l.genre === 'paiement' ? `${l.de}, ${l.detail}` : l.genre === 'virement' ? (sort ? `Vers ${l.vers}` : `Depuis ${l.de}`) : [l.vers && l.titre === 'La LLC te verse' ? `Vers ${l.vers}` : '', l.detail].filter(Boolean).join(', ')}</span>
                    </div>
                  </td>
                  <td className="num">{entre ? m(entre) : <span className="sous">—</span>}</td>
                  <td className="num">{sort ? m(sort) : <span className="sous">—</span>}</td>
                  <td className="num fort">{m(apres)}</td>
                </tr>
              ))}
              <tr>
                <td style={{ whiteSpace: 'nowrap' }}>{dateFr(compte.depart_le)}</td>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">Au départ</span>
                    <span className="petit">Ce que tu as noté en ajoutant le compte</span>
                  </div>
                </td>
                <td className="num">
                  <span className="sous">—</span>
                </td>
                <td className="num">
                  <span className="sous">—</span>
                </td>
                <td className="num fort">{m(compte.depart)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="pile">
        <h2>{nomSolde}</h2>
        <div className="tableau bloc">
          <table style={{ minWidth: 700 }}>
            <thead>
              <tr>
                <th scope="col">Mis à jour le</th>
                <th scope="col" className="num">
                  {nomSolde}
                </th>
                <th scope="col" className="num">
                  Argent de la LLC
                </th>
                <th scope="col" className="num">
                  Écart
                </th>
              </tr>
            </thead>
            <tbody>
              {[...soldes, { id: 'depart', date: compte.depart_le, solde: compte.solde_depart, argent: compte.depart }].map((s) => (
                <tr key={s.id}>
                  <td>{s.id === 'depart' ? `${dateFr(s.date)}, au départ` : dateFr(s.date)}</td>
                  <td className="num">{m(s.solde)}</td>
                  <td className="num">{m(s.argent)}</td>
                  <td className="num fort">{m(Math.round((s.solde - s.argent) * 100) / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
