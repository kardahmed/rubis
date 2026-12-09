import Link from 'next/link'
import { retirerFraisFacture } from '@/app/(app)/tresorerie/actions'
import { dateFr } from '@/lib/calculs'
import { nomCategorie } from '@/lib/categories'
import type { DepenseFacture } from '@/lib/donnees-tresorerie'
import { da } from '@/lib/format'
import { enDeviseCompte } from '@/lib/tresorerie'
import { Icone, classeBouton } from './ui'

// Frais d'une facture (maquette validée le 06/12/2026) : les dépenses de la trésorerie qui visent cette facture.
// Visibles par lui seul : jamais sur le PDF ni dans l'espace du client.
const totalDa = (frais: DepenseFacture[]) => frais.reduce((t, f) => t + (f.montant_da ?? 0), 0)

export function FraisFacture({ factureId, frais }: { factureId: string; frais: DepenseFacture[] }) {
  const sansTaux = frais.some((f) => f.montant_da === null)
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Frais de cette facture</h2>
        <div className="ligne" style={{ gap: 10 }}>
          <Link href={`/factures/${factureId}/lier`} className={classeBouton('secondaire', 'bas')}>
            Lier une dépense
          </Link>
          <Link href={`/factures/${factureId}/frais`} className={classeBouton('secondaire', 'bas')}>
            <Icone nom="plus" />
            Ajouter un frais
          </Link>
        </div>
      </div>
      {frais.length === 0 ? (
        <p className="sous">Aucun frais pour l’instant. Ajoute ce que ce travail t’a coûté, ou lie une dépense déjà saisie dans ta trésorerie.</p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th scope="col">Ce que c’est</th>
                <th scope="col">Date</th>
                <th scope="col">Payé depuis</th>
                <th scope="col" className="num">
                  Montant
                </th>
                <th scope="col" aria-label="Modifier ou retirer" />
              </tr>
            </thead>
            <tbody>
              {frais.map((f) => (
                <tr key={f.id}>
                  <td>
                    <div className="deux-lignes">
                      <span className="fort">{f.libelle || 'Dépense'}</span>
                      <span className="petit">{nomCategorie(f.categorie) || 'À classer'}</span>
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.date)}</td>
                  <td className="sous">{f.compte_nom}</td>
                  <td className="num">
                    {enDeviseCompte(f.montant, f.devise)}
                    {f.devise !== 'DZD' && f.montant_da !== null && <div className="petit">{da(f.montant_da)}</div>}
                  </td>
                  <td className="num">
                    <div className="ligne" style={{ gap: 4, justifyContent: 'flex-end' }}>
                    <Link href={`/factures/${factureId}/frais/${f.id}`} className={classeBouton('nu', 'bas')} aria-label={`Modifier : ${f.libelle || 'dépense'}`}>
                      Modifier
                    </Link>
                    {/* La dépense reste dans la trésorerie, sans facture : elle peut se lier de nouveau. */}
                    <form action={retirerFraisFacture}>
                      <input type="hidden" name="facture_id" value={factureId} />
                      <input type="hidden" name="depense_id" value={f.id} />
                      <button type="submit" className={classeBouton('nu', 'bas')} aria-label={`Retirer de la facture : ${f.libelle || 'dépense'}`}>
                        Retirer
                      </button>
                    </form>
                    </div>
                  </td>
                </tr>
              ))}
              <tr>
                <td className="fort">Total des frais</td>
                <td />
                <td />
                <td className="num fort">{da(totalDa(frais))}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {sansTaux && (
        <p className="remarque attention">
          <Icone nom="info" taille={16} />
          <span>Un frais en dollars ou en euros attend son taux dans « Mes informations » : il n’est pas encore compté en DA.</span>
        </p>
      )}
      <p className="remarque">
        <Icone nom="cadenas" taille={16} />
        <span>Visible par toi seul : jamais sur le PDF ni dans l’espace du client. Chaque frais est aussi une sortie de ta trésorerie, sur le compte qui l’a payé.</span>
      </p>
    </section>
  )
}

// Ce que la facture rapporte : ce que le client a payé (sans le droit de timbre ni les chèques rejetés), moins ses frais en DA.
// Le bénéfice de la facture : ce qu'elle facture (hors droit de timbre, avoirs ôtés), moins ses frais
// (budget Ads dépensé, sous-traitance, impression…). Puis, à ce jour : ce que le client a payé, moins les frais.
export function RapporteFacture({ facture, paye, frais }: { facture: number; paye: number; frais: DepenseFacture[] }) {
  const total = totalDa(frais)
  const benefice = facture - total
  const aCeJour = paye - total
  const couleur = (n: number) => (n > 0 ? 'var(--vert)' : n < 0 ? 'var(--sombre)' : undefined)
  const montant = (n: number) => (n < 0 ? `− ${da(-n)}` : da(n))
  const marge = facture > 0 ? Math.round((benefice / facture) * 100) : 0
  return (
    <div className="tuile">
      <div className="deux-lignes">
        <span className="chiffre-titre">Bénéfice</span>
        <span className="chiffre-grand" style={{ color: couleur(benefice) }}>
          {montant(benefice)}
        </span>
        <span className="petit">{frais.length ? `${marge} % de la facture, une fois ses frais ôtés` : 'Ajoute les frais de cette facture (budget Ads, sous-traitance…) pour voir ton bénéfice.'}</span>
      </div>
      <hr />
      <div className="cle-valeur">
        <span>Facturé</span>
        <span>{da(facture)}</span>
      </div>
      <div className="cle-valeur">
        <span>Frais ({frais.length})</span>
        <span>− {da(total)}</span>
      </div>
      {paye < facture && (
        <div className="cle-valeur">
          <span>À ce jour : payé moins les frais</span>
          <span style={{ color: couleur(aCeJour) }}>{montant(aCeJour)}</span>
        </div>
      )}
    </div>
  )
}
