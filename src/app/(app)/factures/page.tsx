import type { Metadata } from 'next'
import Link from 'next/link'
import { TableFactures } from '@/components/TableFactures'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { aujourdhui, etatFacture, nomMois, type EtatFacture } from '@/lib/calculs'
import { listerFactures, listerPaiements } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Factures' }

const ETATS: [string, string, EtatFacture | null][] = [
  ['', 'Toutes', null],
  ['brouillon', 'Brouillons', 'brouillon'],
  ['nonpayee', 'Non payées', 'nonpayee'],
  ['partielle', 'Partielles', 'partielle'],
  ['retard', 'En retard', 'retard'],
  ['payee', 'Payées', 'payee'],
]
const PAGE = 20
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const pluriel = (n: number) => `${n} facture${n > 1 ? 's' : ''}`
// « 4 factures et 2 brouillons affichés »
const affiches = (liste: { etat: EtatFacture }[]) => {
  const b = liste.filter((f) => f.etat === 'brouillon').length
  const n = liste.length - b
  if (!b) return `${pluriel(n)} affichée${n > 1 ? 's' : ''}`
  const brouillons = `${b} brouillon${b > 1 ? 's' : ''}`
  return n ? `${pluriel(n)} et ${brouillons} affichés` : `${brouillons} affiché${b > 1 ? 's' : ''}`
}

export default async function Factures({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; etat?: string | string[]; tout?: string | string[] }>
}) {
  const params = await searchParams
  const recherche = un(params.q)
  const etat = un(params.etat)
  const tout = un(params.tout) === '1'
  const jour = aujourdhui()
  const annee = jour.slice(0, 4)
  const [brutes, paiements] = await Promise.all([listerFactures({ brouillons: true }), listerPaiements(`${annee}-01-01`, `${annee}-12-31`)])
  // Les brouillons passent en tête : ils attendent d'être validés. Ils ne comptent dans aucun total.
  const toutes = brutes.map((f) => ({ ...f, ...etatFacture(f, jour) }))
  const brouillons = toutes.filter((f) => f.etat === 'brouillon')
  const factures = toutes.filter((f) => f.etat !== 'brouillon')
  const liste = [...brouillons, ...factures]

  const mot = recherche.trim().toLowerCase()
  const filtres = liste
    .filter((f) => !etat || f.etat === etat)
    .filter((f) => !mot || (f.numero ?? 'brouillon').toLowerCase().includes(mot) || f.client_nom.toLowerCase().includes(mot))
  const affichees = tout ? filtres : filtres.slice(0, PAGE)

  const ouvertes = factures.filter((f) => f.reste > 0)
  const enRetard = factures.filter((f) => f.etat === 'retard')
  const somme = (liste: { reste: number }[]) => liste.reduce((a, f) => a + f.reste, 0)
  const duMois = paiements.filter((p) => p.date.startsWith(jour.slice(0, 7))).reduce((a, p) => a + p.montant, 0)
  const delAnnee = paiements.reduce((a, p) => a + p.montant, 0)
  const lien = (e: string, extra = '') => {
    const p = new URLSearchParams()
    if (e) p.set('etat', e)
    if (recherche) p.set('q', recherche)
    const s = p.toString() + extra
    return s ? `/factures?${s}` : '/factures'
  }

  return (
    <>
      <Entete
        titre="Factures"
        sous={
          liste.length
            ? `${pluriel(factures.filter((f) => f.date.startsWith(annee)).length)} en ${annee}${brouillons.length ? `, ${brouillons.length} brouillon${brouillons.length > 1 ? 's' : ''}` : ''}`
            : 'Aucune facture pour l’instant'
        }
        actions={
          <>
            <LienBouton href="/factures/releve" icone="televerser">
              Importer un relevé
            </LienBouton>
            <LienBouton href="/factures/nouvelle" genre="principal" icone="plus">
              Nouvelle facture
            </LienBouton>
          </>
        }
      />
      {liste.length === 0 ? (
        <div className="bloc vide">
          <p>Crée ta première facture, directement ou à partir d’un devis accepté.</p>
          <LienBouton href="/factures/nouvelle" icone="plus">
            Nouvelle facture
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: 'À encaisser', valeur: da(somme(ouvertes)), note: `${pluriel(ouvertes.length)}${brouillons.length ? ', brouillons non comptés' : ''}` },
              { label: 'En retard', valeur: da(somme(enRetard)), note: pluriel(enRetard.length), ...(enRetard.length ? { ton: 'alerte' as const, icone: 'alerte' as const } : {}) },
              { label: `Encaissé en ${nomMois(jour)}`, valeur: da(duMois), note: `${da(delAnnee)} depuis janvier` },
            ]}
          />
          <div className="ligne entre">
            <nav className="onglets controle" aria-label="Filtrer par état">
              {ETATS.map(([cle, label, e]) => (
                <Link key={cle} href={lien(cle)} aria-current={etat === cle ? 'true' : undefined}>
                  {label}
                  <span>{e ? liste.filter((f) => f.etat === e).length : liste.length}</span>
                </Link>
              ))}
            </nav>
            <form className="ligne" role="search" style={{ flex: '1 1 280px', justifyContent: 'flex-end' }}>
              {etat && <input type="hidden" name="etat" value={etat} />}
              <div className="recherche controle">
                <Icone nom="recherche" />
                <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher une facture ou un client" placeholder="Rechercher une facture ou un client" />
              </div>
            </form>
          </div>
          {filtres.length === 0 ? (
            <p className="sous">Aucune facture ne correspond.</p>
          ) : (
            <TableFactures
              key={`${etat}|${recherche}|${tout}`}
              lignes={affichees.map((f) => ({
                id: f.id,
                numero: f.numero,
                etat: f.etat,
                retard: f.retard,
                devis_numero: f.devis_numero,
                tranche: f.tranche,
                tranches: f.tranches,
                client_nom: f.client_nom,
                date: f.date,
                echeance: f.echeance,
                total: f.total,
                paye: f.paye,
                reste: f.reste,
              }))}
            />
          )}
          {filtres.length > 0 && (
            <div className="suite">
              <div>
                {affiches(affichees)} sur {filtres.length}
              </div>
              {!tout && filtres.length > PAGE && (
                <Link href={lien(etat, `${etat || recherche ? '&' : ''}tout=1`)} className="lien-action">
                  Afficher les plus anciennes
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
