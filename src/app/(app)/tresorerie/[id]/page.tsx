import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MontantLigne, quandReleve } from '@/components/tresorerie'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireTresorerie } from '@/lib/donnees-tresorerie'
import { effetsDe, enDeviseCompte, etatCompte, lignesDuCompte, lignesTresorerie, NOMS_DEVISE, travailAu } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Compte' }

// La page d'un compte : ses deux chiffres, ses mouvements, et les mises à jour du solde de la banque.
export default async function PageCompte({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const t = await lireTresorerie()
  const compte = t.comptes.find((c) => c.id === id)
  if (!compte) notFound()
  const etat = etatCompte(compte, t.mouvements, t.paiements, t.soldes)
  const m = (n: number) => enDeviseCompte(n, compte.devise)
  const liquide = compte.genre === 'especes'

  // Ses mouvements, du plus récent au plus ancien, avec l'argent du travail après chacun.
  const lignes = lignesDuCompte(compte, lignesTresorerie(t.comptes, t.mouvements, t.paiements, t.nomsBC), etat.travail)

  // Les soldes recopiés : l'argent du travail du même jour, et la différence.
  const effets = effetsDe(compte, t.mouvements, t.paiements)
  const soldes = t.soldes
    .filter((s) => s.compte_id === compte.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
    .map((s) => ({ id: s.id, date: s.date, solde: s.montant, travail: travailAu(compte, effets, s.date) }))

  return (
    <>
      <Entete
        retour={{ href: '/tresorerie', label: 'Trésorerie' }}
        titre={compte.nom}
        sous={liquide ? 'Ton liquide, en DA.' : `${[compte.banque, NOMS_DEVISE[compte.devise]].filter(Boolean).join(', ')}.`}
        actions={
          <>
            {compte.devise !== 'DZD' && <LienBouton href={`/tresorerie/${compte.id}/lots`}>Lots de {compte.devise === 'USD' ? 'dollars' : 'euros'}</LienBouton>}
            <LienBouton href={`/tresorerie/${compte.id}/modifier`} icone="crayon">
              Modifier le compte
            </LienBouton>
            <LienBouton href={`/tresorerie/${compte.id}/solde`}>{liquide ? 'Compter mon liquide' : 'Mettre à jour le solde'}</LienBouton>
            <LienBouton href="/tresorerie/mouvement" genre="principal" icone="plus">
              Nouveau mouvement
            </LienBouton>
          </>
        }
      />
      <Tuiles
        chiffres={[
          { label: 'Argent du travail', valeur: m(etat.travail), note: 'Ce que Rubis suit sur ce compte' },
          { label: liquide ? 'Liquide compté' : 'Solde de la banque', valeur: m(etat.banque), note: `${quandReleve(etat).replace(/^./, (x) => x.toUpperCase())}${etat.depuis ? ', plus les mouvements notés depuis' : etat.auDepart ? ', au départ' : ', mis à jour par toi'}` },
          { label: 'Ton argent à toi', valeur: m(etat.aToi), note: 'La différence entre les deux' },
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
                  Argent du travail après
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map(({ l, entre, sort, apres: reste }) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateFr(l.date)}</td>
                  <td>
                    <div className="deux-lignes">
                      <span className="fort">{l.titre}</span>
                      <span className="petit">
                        {l.genre === 'versement' ? `Depuis ${l.de}` : l.genre === 'retrait' ? `Vers ${l.vers}` : l.genre === 'virement' ? (sort ? `Vers ${l.vers}` : `Depuis ${l.de}`) : l.genre === 'achat' && entre ? `Depuis ${l.de}${l.detail ? `, ${l.detail}` : ''}` : l.genre === 'paiement' ? `${l.de}, ${l.detail}` : l.detail}
                      </span>
                    </div>
                  </td>
                  <td className="num">{entre ? m(entre) : <span className="sous">—</span>}</td>
                  <td className="num">{sort ? l.genre === 'achat' ? <MontantLigne l={l} /> : m(sort) : <span className="sous">—</span>}</td>
                  <td className="num fort">{m(reste)}</td>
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
        <h2>{liquide ? 'Liquide compté' : 'Solde de la banque'}</h2>
        <div className="tableau bloc">
          <table style={{ minWidth: 700 }}>
            <thead>
              <tr>
                <th scope="col">Mis à jour le</th>
                <th scope="col" className="num">
                  {liquide ? 'Liquide compté' : 'Solde de la banque'}
                </th>
                <th scope="col" className="num">
                  Argent du travail
                </th>
                <th scope="col" className="num">
                  Ton argent à toi
                </th>
              </tr>
            </thead>
            <tbody>
              {[...soldes, { id: 'depart', date: compte.depart_le, solde: compte.solde_depart, travail: compte.depart }].map((s) => (
                <tr key={s.id}>
                  <td>{s.id === 'depart' ? `${dateFr(s.date)}, au départ` : dateFr(s.date)}</td>
                  <td className="num">{m(s.solde)}</td>
                  <td className="num">{m(s.travail)}</td>
                  <td className="num fort">{m(Math.round((s.solde - s.travail) * 100) / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>« Pour toi » baisse l’argent du travail sans toucher au solde de la banque : l’argent reste sur le compte et devient le tien. Tes dépenses à toi ne se notent pas : tu mets à jour le solde quand tu regardes ta banque.</span>
      </p>
    </>
  )
}
