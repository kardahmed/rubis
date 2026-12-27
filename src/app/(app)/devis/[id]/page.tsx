import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditeurDevis } from '@/components/EditeurDevis'
import { PastilleFacture } from '@/components/pastilles'
import { Icone, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, etatFacture } from '@/lib/calculs'
import { estIdentifiant, lireDerniersPrix, lireDevis, lireProfil, lireSuiviDevis, listerClients, listerFactures, listerServices } from '@/lib/donnees'
import { budgetsPourLots, lireFraisDevis, lireTresorerie } from '@/lib/donnees-tresorerie'
import { da } from '@/lib/format'
import { calculerLots } from '@/lib/lots'
import { nomCategorie } from '@/lib/categories'

export const metadata: Metadata = { title: 'Devis' }

// « 50 % », « 33,3 % »
const part = (montant: number, total: number) => (total > 0 ? `${String(Math.round((montant / total) * 1000) / 10).replace('.', ',')} %` : '')

export default async function FicheDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // Tout est lu en une seule fois, en parallèle : le devis, ses factures, ses versions et son historique, les listes de l'éditeur.
  const [devis, liees, clients, services, profil, suivi, derniersPrix] = await Promise.all([
    lireDevis(id),
    estIdentifiant(id) ? listerFactures({ devisId: id, brouillons: true }) : Promise.resolve([]),
    listerClients(),
    listerServices(),
    lireProfil(),
    lireSuiviDevis(id),
    lireDerniersPrix(id),
  ])
  if (!devis) notFound()

  // Frais du projet et coût des dollars des budgets Ads de ses factures (lot 5, 09/12/2026).
  const idsFactures = liees.map((f) => f.id)
  const [frais, tresorerie, budgets] = await Promise.all([lireFraisDevis(devis.id, idsFactures), lireTresorerie(), budgetsPourLots()])
  const compteUsd = tresorerie.comptes.find((c) => c.devise === 'USD')
  const budgetsDevis = compteUsd ? calculerLots(compteUsd, tresorerie.mouvements, budgets).budgets.filter((b) => b.facture_id && idsFactures.includes(b.facture_id)) : []
  const coutAds = budgetsDevis.reduce((s, b) => s + (b.coutTotal ?? 0), 0)
  const totalFrais = frais.reduce((s, f) => s + (f.montant_da ?? 0), 0)
  const benefice = devis.total - coutAds - totalFrais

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

  const blocFrais =
    devis.statut === 'refuse' && !frais.length ? null : (
      <div className="pile carte">
        <div className="ligne" style={{ justifyContent: 'space-between' }}>
          <h2>Frais du projet</h2>
          <Link href={`/devis/${devis.id}/frais`} className={classeBouton('secondaire')}>
            <Icone nom="plus" />
            Ajouter un frais
          </Link>
        </div>
        {frais.length === 0 ? (
          <p className="sous">Aucun frais. Un frais se lie au devis, même avant la facture.</p>
        ) : (
          <div className="pile" style={{ gap: 6 }}>
            {frais.map((f) => (
              <div key={f.id} className="cle-valeur">
                <span>
                  {f.libelle || 'Frais'}
                  <span className="petit"> · {[dateFr(f.date), f.categorie ? nomCategorie(f.categorie) : null, f.compte_nom].filter(Boolean).join(', ')}</span>
                </span>
                <span>{f.montant_da === null ? `${f.montant} ${f.devise}` : da(f.montant_da)}</span>
              </div>
            ))}
            <div className="trait" />
            <div className="cle-valeur fort">
              <span>Total des frais</span>
              <span>{da(totalFrais)}</span>
            </div>
          </div>
        )}
        <div className="trait" />
        <h3 style={{ margin: 0 }}>Ce qu’il te reste sur ce devis</h3>
        <div className="cle-valeur">
          <span>Total du devis</span>
          <span>{da(devis.total)}</span>
        </div>
        {budgetsDevis.length > 0 && (
          <div className="cle-valeur">
            <span>Budget Ads (coût de tes dollars)</span>
            {/* Des dollars sans lot connu n'ont pas de coût : ne pas écrire « 0 DA » à leur place. */}
            <span>{budgetsDevis.every((b) => b.coutTotal === null) ? 'coût inconnu' : `− ${da(coutAds)}`}</span>
          </div>
        )}
        <div className="cle-valeur">
          <span>Frais du projet</span>
          <span>− {da(totalFrais)}</span>
        </div>
        <div className="cle-valeur fort">
          <span>Bénéfice du projet</span>
          <span>{da(benefice)}</span>
        </div>
        {devis.total > 0 && <span className="petit">Soit {Math.round((benefice / devis.total) * 100)} % du devis.</span>}
      </div>
    )

  return (
    <EditeurDevis
      key={devis.id}
      devis={devis}
      clients={clients}
      services={services}
      derniersPrix={derniersPrix}
      activites={profil.activites}
      defauts={{ acompte_pct: profil.acompte_pct, validite_jours: profil.validite_jours, mention_tva: profil.mention_tva }}
      jour={jour}
      facturation={
        <>
          {facturation}
          {blocFrais}
        </>
      }
      actionFacturer={aFacturer && !factures.length ? boutonFacturer() : undefined}
      rouvrable={devis.statut === 'accepte' && !factures.length}
      paye={reste <= 0 && factures.some((f) => f.etat !== 'annulee') && factures.every((f) => f.etat === 'payee' || f.etat === 'annulee')}
      suivi={suivi}
    />
  )
}
