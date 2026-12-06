import type { Metadata } from 'next'
import Link from 'next/link'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lirePrets } from '@/lib/donnees-prets'
import { da } from '@/lib/format'
import { detailDevises, rembourse, sommer, type Pret } from '@/lib/prets'
import { enDa, phraseTaux } from '@/lib/projets'
import { enDeviseCompte } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Prêts' }

const tiret = <span className="sous">—</span>

// Prêts (maquette validée le 06/12/2026) : qui te doit quoi, ce qu'on t'a rendu, et ce qui reste.
export default async function Prets() {
  const { prets, taux } = await lirePrets()
  const enCours = prets.filter((p) => !rembourse(p))
  const finis = prets.filter(rembourse)
  const doit = sommer(prets, 'reste', taux)
  const rendu = sommer(prets, 'rendu', taux)
  const enDevises = prets.some((p) => p.devise !== 'DZD')

  const reste = (p: Pret) => {
    const converti = p.devise === 'DZD' ? null : enDa(p.reste, p.devise, taux)
    return (
      <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
        <span className="fort">{enDeviseCompte(p.reste, p.devise)}</span>
        {converti !== null && <span className="petit">soit {da(converti)}</span>}
      </span>
    )
  }
  const qui = (p: Pret) => (
    <span className="deux-lignes">
      <span className="fort">{p.qui}</span>
      {p.note && <span className="petit">{p.note}</span>}
    </span>
  )

  return (
    <>
      <Entete
        titre="Prêts"
        sous="L’argent que tu as prêté, ce qu’on t’a rendu, et ce qui reste."
        actions={
          <LienBouton href="/prets/nouveau" genre="principal" icone="plus">
            Nouveau prêt
          </LienBouton>
        }
      />
      <Tuiles
        chiffres={[
          { label: 'On te doit', valeur: da(doit.da), note: detailDevises(doit, enDeviseCompte) || 'Personne ne te doit d’argent' },
          { label: 'Déjà rendu', valeur: da(rendu.da), note: detailDevises(rendu, enDeviseCompte) || 'Aucun remboursement pour l’instant' },
        ]}
      />
      <section className="pile">
        <h2>En cours</h2>
        {enCours.length === 0 ? (
          <p className="sous">Personne ne te doit d’argent. Ajoute un prêt avec « Nouveau prêt ».</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 820 }}>
              <thead>
                <tr>
                  <th scope="col">Personne</th>
                  <th scope="col">Prêté le</th>
                  <th scope="col" className="num">
                    Prêté
                  </th>
                  <th scope="col" className="num">
                    Rendu
                  </th>
                  <th scope="col" className="num">
                    Reste
                  </th>
                  <th scope="col">État</th>
                  <th scope="col">
                    <span className="visuellement-cache">Noter un remboursement</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {enCours.map((p) => (
                  <tr key={p.id}>
                    <td>{qui(p)}</td>
                    <td>{p.date ? dateFr(p.date) : tiret}</td>
                    <td className="num">{enDeviseCompte(p.montant, p.devise)}</td>
                    <td className="num">{enDeviseCompte(p.rendu, p.devise)}</td>
                    <td className="num">{reste(p)}</td>
                    <td>
                      <Pastille genre="neutre" icone="horloge">
                        En cours
                      </Pastille>
                    </td>
                    <td className="num">
                      <Link href={`/prets/${p.id}/remboursement`} className="lien-action">
                        Remboursement
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <h2>Remboursés</h2>
        {finis.length === 0 ? (
          <p className="sous">Aucun prêt remboursé pour l’instant. Un prêt arrive ici quand on t’a tout rendu.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col">Personne</th>
                  <th scope="col">Prêté le</th>
                  <th scope="col" className="num">
                    Prêté
                  </th>
                  <th scope="col">Remboursé le</th>
                </tr>
              </thead>
              <tbody>
                {finis.map((p) => (
                  <tr key={p.id}>
                    <td>{qui(p)}</td>
                    <td>{p.date ? dateFr(p.date) : tiret}</td>
                    <td className="num">{enDeviseCompte(p.montant, p.devise)}</td>
                    <td>{p.dernier ? dateFr(p.dernier) : tiret}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Un prêt sort de ton argent à toi : il ne compte ni dans ton chiffre d’affaires, ni dans l’argent du travail.</span>
      </p>
      {enDevises && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>{phraseTaux(taux)}</span>
        </p>
      )}
    </>
  )
}
