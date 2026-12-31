import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Diffusion } from '@/components/meta-campagnes'
import { Entete, LienBouton } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireClientLlc } from '@/lib/donnees-llc'
import { dateCampagne, listerCampagnesClientLlc } from '@/lib/donnees-llc-campagnes'
import { usd } from '@/lib/format'
import { aFacturerLlc, nomDevise, nomPaiement } from '@/lib/llc'

export const metadata: Metadata = { title: 'Fiche client de la LLC' }

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>{valeur || <span className="sous">Non renseigné</span>}</dd>
  </div>
)
const pct = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`

// La fiche d'un client de la LLC (30/12/2026), en deux onglets : ses informations (sa marge et ses frais de transaction, vus par
// Ahmad seul) et ses campagnes de Meta, avec leur dépense réelle en dollars et ce qui lui est facturé dessus.
export default async function FicheClientLlc({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ onglet?: string | string[] }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const client = await lireClientLlc(id)
  if (!client) notFound()
  const onglet = sp.onglet === 'campagnes' ? 'campagnes' : 'infos'
  const onglets: [string, string][] = [
    ['infos', 'Informations'],
    ['campagnes', 'Campagnes'],
  ]
  const campagnes = onglet === 'campagnes' ? await listerCampagnesClientLlc(client.id) : []
  const lignes = campagnes.map((c) => {
    const dollars = c.totaux ? (c.compte.devise === 'USD' ? c.totaux.depense : c.totaux.dollars) : 0
    return { c, dollars, facture: dollars === null ? null : aFacturerLlc(dollars, client) }
  })
  const connues = lignes.every((l) => l.dollars !== null)
  const totalDollars = lignes.reduce((a, l) => a + (l.dollars ?? 0), 0)
  const totalFacture = lignes.reduce((a, l) => a + (l.facture ?? 0), 0)
  return (
    <>
      <Entete
        retour={{ href: '/llc/clients', label: 'Clients de la LLC' }}
        titre={client.nom}
        sous={[client.pays, client.email].filter(Boolean).join(', ') || undefined}
        actions={
          onglet === 'campagnes' ? (
            <LienBouton href={`/llc/clients/${client.id}/campagnes`} genre="principal" icone="plus">
              Attribuer des campagnes
            </LienBouton>
          ) : (
            <LienBouton href={`/llc/clients/${client.id}/modifier`} icone="crayon">
              Modifier
            </LienBouton>
          )
        }
      />
      <nav className="onglets controle" aria-label="Fiche client" style={{ alignSelf: 'flex-start' }}>
        {onglets.map(([cle, nom]) => (
          <Link key={cle} href={cle === 'infos' ? `/llc/clients/${client.id}` : `/llc/clients/${client.id}?onglet=${cle}`} aria-current={cle === onglet ? 'true' : undefined}>
            {nom}
          </Link>
        ))}
      </nav>
      {onglet === 'infos' && (
        <section className="pile">
          <dl className="coordonnees">
            <Ligne label="Nom" valeur={client.nom} />
            <Ligne label="Pays" valeur={client.pays} />
            <Ligne label="Adresse" valeur={client.adresse} />
            <Ligne label="E-mail pour les factures" valeur={client.email} />
            <Ligne label="Numéro fiscal ou de TVA" valeur={client.numero_fiscal} />
            <Ligne label="Devise" valeur={nomDevise(client.devise)} />
            <Ligne label="Payé par" valeur={nomPaiement(client.paiement)} />
            <Ligne label="Marge" valeur={pct(client.marge_pct)} />
            <Ligne label="Frais de transaction" valeur={pct(client.frais_pct)} />
          </dl>
        </section>
      )}
      {onglet === 'campagnes' &&
        (lignes.length === 0 ? (
          <div className="bloc vide">
            <p>Aucune campagne attribuée à {client.nom}.</p>
            <LienBouton href={`/llc/clients/${client.id}/campagnes`} icone="plus">
              Attribuer des campagnes
            </LienBouton>
          </div>
        ) : (
          <div className="tableau bloc pj-defile haut">
            <table style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  <th scope="col">Compte pub</th>
                  <th scope="col">Diffusion</th>
                  <th scope="col">Début</th>
                  <th scope="col" className="num">
                    Dépense
                  </th>
                  <th scope="col" className="num">
                    À facturer
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map(({ c, dollars, facture }) => (
                  <tr key={c.id}>
                    <td className="fort">{c.nom}</td>
                    <td>{c.compte.nom}</td>
                    <td>
                      <Diffusion etat={c.etat} />
                    </td>
                    <td>{dateFr(dateCampagne(c))}</td>
                    <td className="num">{dollars === null ? <span className="sous">—</span> : usd(dollars)}</td>
                    <td className="num fort">{facture === null ? <span className="sous">—</span> : usd(facture)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    {lignes.length} campagne{lignes.length > 1 ? 's' : ''}
                  </td>
                  <td />
                  <td />
                  <td />
                  <td className="num">{connues ? usd(totalDollars) : <span className="sous">—</span>}</td>
                  <td className="num fort">{connues ? usd(totalFacture) : <span className="sous">—</span>}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
    </>
  )
}
