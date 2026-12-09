import type { Metadata } from 'next'
import { Fragment } from 'react'
import { CarteCompte, TableMouvements } from '@/components/tresorerie'
import { Entete, Icone, LienBouton, Tuiles, type Chiffre } from '@/components/ui'
import { CATEGORIES, nomCategorie } from '@/lib/categories'
import { compteEspeces, lireTresorerie, sortiesParCategorie } from '@/lib/donnees-tresorerie'
import { da } from '@/lib/format'
import { enDeviseCompte, etatCompte, lignesTresorerie, type DeviseCompte } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Trésorerie' }

const AFFICHEES = 30

// Trésorerie : ses comptes avec leurs deux chiffres, puis les derniers mouvements (décisions du 05/12/2026).
export default async function Tresorerie() {
  await compteEspeces()
  const annee = new Date().getFullYear()
  const [t, parCategorie] = await Promise.all([lireTresorerie(), sortiesParCategorie(annee)])
  // Les sorties de l'année par groupe de catégories ; la Sadaka à part (règle du 09/12/2026).
  const groupes = [...CATEGORIES.map((g) => ({ titre: g.titre, lignes: parCategorie.filter((c) => g.liste.some(([k]) => k === c.categorie)) })), { titre: 'À classer', lignes: parCategorie.filter((c) => !c.categorie) }].filter((g) => g.lignes.length)
  const sadaka = parCategorie.filter((c) => c.categorie === 'sadaka').reduce((s, c) => s + c.montant_da, 0)
  const etats = t.comptes.map((c) => etatCompte(c, t.mouvements, t.paiements, t.soldes))
  const lignes = lignesTresorerie(t.comptes, t.mouvements, t.paiements, t.nomsBC)

  // Les chiffres du haut : l'argent du travail par devise, puis son argent à lui sur ses comptes en DA.
  const enDevise = (d: DeviseCompte) => etats.filter((e) => e.compte.devise === d)
  const total = (liste: typeof etats, cle: 'travail' | 'aToi') => liste.reduce((s, e) => s + e[cle], 0)
  const enDa = enDevise('DZD')
  const chiffres: Chiffre[] = [
    { label: 'Argent du travail en DA', valeur: enDeviseCompte(total(enDa, 'travail'), 'DZD'), note: enDa.length > 1 ? `Sur tes ${enDa.length} comptes en DA` : 'Sur ton compte en DA' },
  ]
  for (const [d, nom] of [
    ['USD', 'dollars'],
    ['EUR', 'euros'],
  ] as const) {
    const liste = enDevise(d)
    if (liste.length) chiffres.push({ label: `Argent du travail en ${nom}`, valeur: enDeviseCompte(total(liste, 'travail'), d), note: liste.length > 1 ? `Sur tes ${liste.length} comptes en ${nom}` : `Sur ${liste[0].compte.nom}` })
  }
  const avecArgent = enDa.filter((e) => e.aToi !== 0)
  chiffres.push({
    label: 'Ton argent à toi',
    valeur: enDeviseCompte(total(enDa, 'aToi'), 'DZD'),
    note: avecArgent.length === 1 ? `Sur ${avecArgent[0].compte.nom}` : 'Sur tes comptes en DA',
  })

  return (
    <>
      <Entete
        titre="Trésorerie"
        sous="Tes comptes, leur solde, et l’argent qui passe de l’un à l’autre."
        actions={
          <>
            <LienBouton href="/tresorerie/sortie" icone="televerser">
              Nouvelle sortie
            </LienBouton>
            <LienBouton href="/tresorerie/achat" icone="cycle">
              Acheter des devises
            </LienBouton>
            <LienBouton href="/tresorerie/mouvement" genre="principal" icone="plus">
              Nouveau mouvement
            </LienBouton>
          </>
        }
      />
      <Tuiles chiffres={chiffres} />
      <section className="pile">
        <div className="ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <h2>Tes comptes</h2>
          <LienBouton href="/tresorerie/compte" icone="plus">
            Ajouter un compte
          </LienBouton>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap: 16 }}>
          {etats.map((e) => (
            <CarteCompte key={e.compte.id} etat={e} />
          ))}
        </div>
      </section>
      <section className="pile">
        <h2>Sorties {annee} par catégorie</h2>
        {groupes.length === 0 ? (
          <p className="sous">Aucune sortie cette année.</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <thead>
                <tr>
                  <th scope="col">Catégorie</th>
                  <th scope="col" className="num">
                    Sorties
                  </th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {groupes.map((g) => (
                  <Fragment key={g.titre}>
                    <tr>
                      <td className="fort" colSpan={2}>
                        {g.titre}
                      </td>
                      <td className="num fort">{da(g.lignes.reduce((s, c) => s + c.montant_da, 0))}</td>
                    </tr>
                    {g.lignes
                      .sort((a, b) => b.montant_da - a.montant_da)
                      .map((c) => (
                        <tr key={`${g.titre}-${c.categorie}`}>
                          <td style={{ paddingLeft: 28 }}>{c.categorie ? nomCategorie(c.categorie) : 'Sans catégorie'}</td>
                          <td className="num">{c.nombre}</td>
                          <td className="num">
                            {da(c.montant_da)}
                            {c.sans_taux > 0 && <div className="petit">+ {c.sans_taux} sans taux</div>}
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {sadaka > 0 && (
          <p className="remarque">
            <Icone nom="coche" taille={16} />
            <span>Sadaka {annee} : {da(sadaka)}, la rémunération versée par la banque, comptée sur son montant brut.</span>
          </p>
        )}
      </section>
      <section className="pile">
        <h2>Derniers mouvements</h2>
        {lignes.length === 0 ? (
          <p className="sous">Aucun mouvement pour l’instant. Les paiements de tes factures, tes versements, tes retraits, tes achats de devises et tes sorties s’afficheront ici.</p>
        ) : (
          <>
            <TableMouvements lignes={lignes.slice(0, AFFICHEES)} />
            {lignes.length > AFFICHEES && <p className="petit">Les {AFFICHEES} derniers mouvements sont affichés. Ouvre un compte pour voir tous les siens.</p>}
          </>
        )}
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>L’argent du travail, c’est ce que Rubis suit : les paiements, les versements, les retraits, les achats de devises et les sorties. Le solde de la banque, c’est toi qui le mets à jour. La différence entre les deux, c’est ton argent à toi.</span>
      </p>
      <p className="remarque">
        <Icone nom="coche" taille={16} />
        <span>Le chiffre d’affaires à déclarer ne change pas : il compte toujours tous les paiements, espèces comprises.</span>
      </p>
    </>
  )
}
