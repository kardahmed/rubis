import type { Metadata } from 'next'
import Link from 'next/link'
import { PastilleDevis } from '@/components/pastilles'
import { Entete, LienBouton, Tuiles } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { listerDevisLlc } from '@/lib/donnees-llc'
import { montantLlc, totalDevisLlc, type DevisLlc, type StatutDevisLlc } from '@/lib/llc'

export const metadata: Metadata = { title: 'Devis de la LLC' }

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const STATUTS: [StatutDevisLlc, string][] = [
  ['brouillon', 'Brouillons'],
  ['envoye', 'Envoyés'],
  ['accepte', 'Acceptés'],
  ['refuse', 'Refusés'],
]
// Les montants dans chaque devise à part : les dollars et les euros ne s'additionnent pas.
const somme = (liste: DevisLlc[]) =>
  (['USD', 'EUR'] as const)
    .map((d) => [d, liste.filter((x) => x.devise === d).reduce((t, x) => t + totalDevisLlc(x), 0)] as const)
    .filter(([d, n]) => d === 'USD' || n > 0)
    .map(([d, n]) => montantLlc(Math.round(n * 100) / 100, d))
    .join(' + ')

// Les devis de la LLC (31/12/2026) : une carte par statut (un clic filtre), puis la liste qui défile.
export default async function DevisLlcListe({ searchParams }: { searchParams: Promise<{ statut?: string | string[] }> }) {
  const [tous, sp] = await Promise.all([listerDevisLlc(), searchParams])
  const statut = STATUTS.find(([s]) => s === un(sp.statut))?.[0] ?? ''
  const liste = statut ? tous.filter((d) => d.statut === statut) : tous
  return (
    <>
      <Entete
        titre="Devis de la LLC"
        actions={
          <LienBouton href="/llc/devis/nouveau" genre="principal" icone="plus">
            Nouveau devis
          </LienBouton>
        }
      />
      <Tuiles
        chiffres={STATUTS.map(([s, nom]) => {
          const siens = tous.filter((d) => d.statut === s)
          return { label: nom, valeur: String(siens.length), note: siens.length ? somme(siens) : 'Aucun', href: statut === s ? '/llc/devis' : `/llc/devis?statut=${s}`, actif: statut === s }
        })}
      />
      {liste.length === 0 ? (
        <div className="bloc vide">
          <p>{statut ? 'Aucun devis ici.' : 'Aucun devis pour l’instant.'}</p>
          <LienBouton href="/llc/devis/nouveau" icone="plus">
            Nouveau devis
          </LienBouton>
        </div>
      ) : (
        <div className="tableau bloc pj-defile haut">
          <table style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th scope="col">Numéro</th>
                <th scope="col">Client</th>
                <th scope="col">Date</th>
                <th scope="col">Valable jusqu’au</th>
                <th scope="col" className="num">
                  Montant
                </th>
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((d) => (
                <tr key={d.id}>
                  <td>
                    <Link href={`/llc/devis/${d.id}`} className="numero">
                      {d.numero ?? 'Brouillon'}
                    </Link>
                  </td>
                  <td className="fort">{d.client_nom}</td>
                  <td>{dateFr(d.date)}</td>
                  <td>{dateFr(d.validite)}</td>
                  <td className="num fort">{montantLlc(totalDevisLlc(d), d.devise)}</td>
                  <td>
                    <PastilleDevis statut={d.statut} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
