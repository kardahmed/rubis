import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditeurDevis } from '@/components/EditeurDevis'
import { PastilleFacture } from '@/components/pastilles'
import { Icone, classeBouton } from '@/components/ui'
import { aujourdhui, etatFacture } from '@/lib/calculs'
import { estIdentifiant, lireDevis, lireProfil, lireSuiviDevis, listerClients, listerFactures, listerServices } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Devis' }

// « 50 % », « 33,3 % »
const part = (montant: number, total: number) => (total > 0 ? `${String(Math.round((montant / total) * 1000) / 10).replace('.', ',')} %` : '')

export default async function FicheDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // Tout est lu en une seule fois, en parallèle : le devis, ses factures, ses versions et son historique, les listes de l'éditeur.
  const [devis, liees, clients, services, profil, suivi] = await Promise.all([
    lireDevis(id),
    estIdentifiant(id) ? listerFactures({ devisId: id, brouillons: true }) : Promise.resolve([]),
    listerClients(),
    listerServices(),
    lireProfil(),
    lireSuiviDevis(id),
  ])
  if (!devis) notFound()

  // Les factures du devis : une seule, ou une par tranche. Les brouillons comptent comme « à valider ».
  const jour = aujourdhui()
  const factures = liees.map((f) => ({ ...f, ...etatFacture(f, jour) })).sort((a, b) => (a.tranche ?? 0) - (b.tranche ?? 0))
  const valide = devis.montant_valide ?? 0
  const reste = devis.total - (devis.montant_facture ?? 0)
  const pct = devis.total > 0 ? Math.round((valide / devis.total) * 100) : 0
  const aFacturer = devis.statut === 'accepte' && reste > 0
  const brouillons = factures.filter((f) => f.etat === 'brouillon').length

  const boutonFacturer = (extra = '') => (
    <Link href={`/devis/${devis.id}/facturer`} className={classeBouton('principal', extra)}>
      <Icone nom="facture" />
      {factures.length ? 'Facturer le reste' : 'Facturer ce devis'}
    </Link>
  )

  const facturation =
    devis.statut === 'refuse' && !factures.length ? null : (
      <div className="pile carte">
        <h2>Facturation</h2>
        {factures.length > 0 ? (
          <>
            <div className="pile" style={{ gap: 8 }}>
              {factures.map((f) => (
                <Link key={f.id} href={`/factures/${f.id}`} className="bloc carte-client">
                  <div className="deux-lignes">
                    <span className="fort">{factures.length > 1 ? `Tranche ${f.tranche} sur ${f.tranches}` : (f.numero ?? 'Facture')}</span>
                    <span className="petit">
                      {[factures.length > 1 ? f.numero : null, da(f.total), `${part(f.total, devis.total)} du devis`].filter(Boolean).join(', ')}
                    </span>
                  </div>
                  <PastilleFacture etat={f.etat} retard={f.retard} />
                </Link>
              ))}
            </div>
            <div className="trait" />
            <div className="cle-valeur">
              <span>Factures validées</span>
              <span>
                {da(valide)} sur {da(devis.total)}
              </span>
            </div>
            <div className="pile" style={{ gap: 6 }}>
              <div className="jauge" role="img" aria-label={`${pct} % du devis facturé`}>
                <div style={{ width: `${pct}%` }} />
              </div>
              <span className="petit">{pct}&nbsp;% du devis facturé</span>
            </div>
            {aFacturer && (
              <>
                <div className="cle-valeur">
                  <span>Reste à facturer</span>
                  <span>{da(reste)}</span>
                </div>
                {boutonFacturer('large')}
              </>
            )}
            {brouillons > 0 && (
              <p className="remarque">
                <Icone nom="info" taille={16} />
                <span>Chaque brouillon prend son numéro quand tu le valides.</span>
              </p>
            )}
          </>
        ) : devis.statut === 'accepte' ? (
          <>
            <p className="sous">Ce devis n’est pas encore facturé.</p>
            <div className="cle-valeur">
              <span>Montant du devis</span>
              <span>{da(devis.total)}</span>
            </div>
            {boutonFacturer('large')}
          </>
        ) : (
          <>
            <button type="button" className={classeBouton('secondaire', 'large')} disabled>
              <Icone nom="facture" />
              Facturer ce devis
            </button>
            <p className="petit">Disponible dès que le devis est accepté.</p>
          </>
        )}
      </div>
    )

  return (
    <EditeurDevis
      key={devis.id}
      devis={devis}
      clients={clients}
      services={services}
      defauts={{ acompte_pct: profil.acompte_pct, validite_jours: profil.validite_jours, mention_tva: profil.mention_tva }}
      jour={jour}
      facturation={facturation}
      actionFacturer={aFacturer && !factures.length ? boutonFacturer() : undefined}
      rouvrable={devis.statut === 'accepte' && !factures.length}
      paye={reste <= 0 && factures.some((f) => f.etat !== 'annulee') && factures.every((f) => f.etat === 'payee' || f.etat === 'annulee')}
      suivi={suivi}
    />
  )
}
