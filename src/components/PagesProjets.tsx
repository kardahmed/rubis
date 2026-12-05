// Projets (décisions du 05/12/2026) : la liste et la page d'un projet, communes aux deux entreprises.
// `base` : où l'on se trouve, « /projets » côté auto-entreprise ou « /llc/projets » côté LLC (le menu suit).
// Un projet reçoit l'argent des deux entreprises (partie 3, lot 4) : les paiements des factures de l'auto-entreprise
// et de la LLC, leurs sorties (dépenses, pub, abonnements payés, frais Stripe, dépenses de la LLC).
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireProjets } from '@/lib/donnees-projets'
import { da, usd } from '@/lib/format'
import { avecSigne, bilanProjet, phraseTaux, rentreeEnDa, sortieEnDa } from '@/lib/projets'
import { enDeviseCompte, eur } from '@/lib/tresorerie'

const PASSAGES = 'Les versements, les retraits, les achats de devises, « Pour toi », « La LLC te verse » et les versements de Stripe ne vont dans aucun projet : ce sont des passages d’un compte à l’autre.'

// Les devises d'une sortie : « dont 120,00 $, 50,00 € » ; « (sans taux) » quand un taux manque.
const enDevises = (dollars: number, euros: number, sansTaux: boolean) => [dollars ? usd(dollars) : '', euros ? eur(euros) : ''].filter(Boolean).join(', ') + (sansTaux ? ' (sans taux)' : '')

export async function ListeProjets({ base }: { base: string }) {
  const { projets, rentrees, sorties, taux } = await lireProjets()
  const bilans = projets.map((p) => bilanProjet(p, rentrees, sorties, taux))
  return (
    <>
      <Entete
        titre="Projets"
        sous="Ce que chaque projet a fait rentrer, ce qu’il a coûté, et ce qu’il te rapporte."
        actions={
          <LienBouton href={`${base}/nouveau`} genre="principal" icone="plus">
            Nouveau projet
          </LienBouton>
        }
      />
      <div className="tableau bloc">
        <table style={{ minWidth: 760 }}>
          <thead>
            <tr>
              <th scope="col">Projet</th>
              <th scope="col" className="num">
                Rentré
              </th>
              <th scope="col" className="num">
                Sorti
              </th>
              <th scope="col" className="num">
                Ce qu’il te rapporte
              </th>
            </tr>
          </thead>
          <tbody>
            {bilans.map((b) => (
              <tr key={b.projet.id}>
                <td>
                  <Link href={`${base}/${b.projet.id}`} className="deux-lignes" style={{ color: 'inherit' }}>
                    <span className="fort">{b.projet.nom}</span>
                    <span className="petit">{b.projet.agence ? 'Ton premier projet' : `Créé le ${dateFr(b.projet.created_at.slice(0, 10))}`}</span>
                  </Link>
                </td>
                <td className="num">
                  <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                    <span>{b.rentre ? da(b.rentre) : <span className="sous">—</span>}</span>
                    {b.parLlc > 0 && <span className="petit">dont {da(b.parLlc)} par la LLC</span>}
                  </span>
                </td>
                <td className="num">
                  <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                    <span>{da(b.sorti)}</span>
                    {(b.dollars > 0 || b.euros > 0) && <span className="petit">dont {enDevises(b.dollars, b.euros, b.sansTaux)}</span>}
                  </span>
                </td>
                <td className="num fort" style={b.resultat < 0 ? { color: 'var(--sombre)' } : undefined}>
                  {avecSigne(b.resultat)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>L’agence est ton premier projet : les factures et les sorties de tes deux entreprises y vont d’office. Tu choisis un autre projet sur la facture (ses paiements suivent) ou sur la sortie.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>{phraseTaux(taux)}</span>
      </p>
    </>
  )
}

export async function FicheProjet({ id, base }: { id: string; base: string }) {
  const { projets, rentrees, sorties, taux } = await lireProjets()
  const projet = projets.find((p) => p.id === id)
  if (!projet) notFound()
  const b = bilanProjet(projet, rentrees, sorties, taux)
  const siennes = rentrees.filter((r) => r.projet_id === projet.id)
  const sortiesDuProjet = sorties.filter((s) => s.projet_id === projet.id)
  const avecLlc = siennes.some((r) => r.llc)

  return (
    <>
      <Entete
        retour={{ href: base, label: 'Projets' }}
        titre={projet.nom}
        sous={projet.agence ? 'Ton premier projet : les factures et les sorties de tes deux entreprises y vont d’office.' : `Créé le ${dateFr(projet.created_at.slice(0, 10))}.`}
        actions={
          <LienBouton href={`${base}/${projet.id}/renommer`} icone="crayon">
            Renommer
          </LienBouton>
        }
      />
      <Tuiles
        chiffres={[
          { label: 'Rentré', valeur: da(b.rentre), note: b.parLlc > 0 ? `Dont ${da(b.parLlc)} par la LLC` : `${siennes.length} paiement${siennes.length > 1 ? 's' : ''} de ses factures` },
          {
            label: 'Sorti',
            valeur: da(b.sorti),
            note: b.dollars || b.euros ? `Dont ${enDevises(b.dollars, b.euros, false)}${b.sansTaux ? ', un taux manque' : ', comptés en DA'}` : `${sortiesDuProjet.length} sortie${sortiesDuProjet.length > 1 ? 's' : ''}`,
          },
          { label: 'Ce qu’il te rapporte', valeur: avecSigne(b.resultat), note: 'Rentré moins sorti', ...(b.resultat < 0 ? { ton: 'alerte' as const } : {}) },
        ]}
      />
      <section className="pile">
        <h2>Ce qui est rentré</h2>
        {siennes.length === 0 ? (
          <p className="sous">Aucun paiement pour l’instant. Choisis ce projet sur une facture : ses paiements viendront ici.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: avecLlc ? 820 : 720 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 120 }}>
                    Date
                  </th>
                  <th scope="col">Facture</th>
                  <th scope="col">Client</th>
                  {avecLlc && <th scope="col">Entreprise</th>}
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {siennes.map((r) => {
                  const enDa = rentreeEnDa(r, taux)
                  return (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(r.date)}</td>
                      <td>
                        <Link href={r.lien} className="numero">
                          {r.facture_numero}
                        </Link>
                      </td>
                      <td>{r.client_nom}</td>
                      {avecLlc && <td>{r.llc ? 'LLC' : 'Auto-entreprise'}</td>}
                      <td className="num">
                        {r.devise === 'DZD' ? (
                          <span className="fort" style={{ color: 'var(--vert)' }}>
                            + {da(r.montant)}
                          </span>
                        ) : (
                          <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                            <span className="fort" style={{ color: 'var(--vert)' }}>
                              {enDa !== null ? `+ ${da(enDa)}` : `+ ${enDeviseCompte(r.montant, r.devise)}`}
                            </span>
                            <span className="petit">{enDa !== null ? enDeviseCompte(r.montant, r.devise) : 'Pas de taux'}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <h2>Ce qui est sorti</h2>
        {sortiesDuProjet.length === 0 ? (
          <p className="sous">Aucune sortie pour l’instant. Choisis ce projet sur une dépense, une pub ou un abonnement payé.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 120 }}>
                    Date
                  </th>
                  <th scope="col">Sortie</th>
                  <th scope="col">Payé depuis</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortiesDuProjet.map((s) => {
                  const enDa = sortieEnDa(s, taux)
                  return (
                    <tr key={s.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(s.date)}</td>
                      <td>
                        <div className="deux-lignes">
                          <span className="fort">{s.titre}</span>
                          {s.detail && <span className="petit">{s.detail}</span>}
                        </div>
                      </td>
                      <td>{s.compte_nom}</td>
                      <td className="num">
                        {s.devise === 'DZD' ? (
                          <span className="fort">− {da(s.montant)}</span>
                        ) : (
                          <span className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                            <span className="fort">− {enDa !== null ? da(enDa) : enDeviseCompte(s.montant, s.devise)}</span>
                            <span className="petit">{enDa !== null ? enDeviseCompte(s.montant, s.devise) : 'Pas de taux'}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>{phraseTaux(taux)}</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>{PASSAGES}</span>
      </p>
    </>
  )
}
