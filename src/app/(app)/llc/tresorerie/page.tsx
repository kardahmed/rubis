import type { Metadata } from 'next'
import { TableMouvements } from '@/components/tresorerie'
import { CarteCompteLlc } from '@/components/tresorerie-llc'
import { Entete, Icone, LienBouton, Tuiles, type Chiffre } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { lireTresorerieLlc } from '@/lib/donnees-llc'
import { HORS_CA, montantLlc, type DeviseLlc } from '@/lib/llc'
import { etatCompteLlc, lignesLlc } from '@/lib/tresorerie-llc'

export const metadata: Metadata = { title: 'Trésorerie de la LLC' }

const AFFICHEES = 30

// La trésorerie de la LLC (partie 3, lot 3, maquette du 05/12/2026) : ses comptes, Stripe, et ce qu'elle te verse.
export default async function TresorerieLlc() {
  const t = await lireTresorerieLlc()
  const etats = t.comptes.map((c) => ({ compte: c, etat: etatCompteLlc(c, t.mouvements, t.reglements, t.soldes) }))
  const lignes = lignesLlc(t.comptes, t.mouvements, t.reglements, t.tesComptes)
  const annee = aujourdhui().slice(0, 4)

  // Les chiffres du haut : l'argent de la LLC par devise, puis ce qu'elle t'a versé cette année.
  const total = (d: DeviseLlc) => Math.round(etats.filter((e) => e.compte.devise === d).reduce((s, e) => s + e.etat.travail * 100, 0)) / 100
  const verse = (d: DeviseLlc) =>
    Math.round(t.mouvements.filter((m) => m.genre === 'verse' && m.date.startsWith(annee) && t.comptes.find((c) => c.id === m.de)?.devise === d).reduce((s, m) => s + m.montant * 100, 0)) / 100
  const chiffres: Chiffre[] = []
  for (const [d, nom] of [
    ['USD', 'dollars'],
    ['EUR', 'euros'],
  ] as const) {
    const liste = etats.filter((e) => e.compte.devise === d)
    if (liste.length) chiffres.push({ label: `Argent de la LLC en ${nom}`, valeur: montantLlc(total(d), d), note: liste.length > 1 ? liste.map((e) => e.compte.nom).join(', ') : `Sur ${liste[0].compte.nom}` })
  }
  const verseUsd = verse('USD')
  const verseEur = verse('EUR')
  if (etats.length)
    chiffres.push({
      label: `Versé à toi en ${annee}`,
      valeur: verseUsd || !verseEur ? montantLlc(verseUsd, 'USD') : montantLlc(verseEur, 'EUR'),
      note: verseUsd && verseEur ? `Et ${montantLlc(verseEur, 'EUR')}` : 'Avec « La LLC te verse »',
    })

  return (
    <>
      <Entete
        titre="Trésorerie de la LLC"
        sous="Les comptes de la LLC, leur solde, et l’argent qui passe de l’un à l’autre."
        actions={
          etats.length ? (
            <>
              <LienBouton href="/llc/tresorerie/depense" icone="televerser">
                Nouvelle dépense
              </LienBouton>
              <LienBouton href="/llc/tresorerie/verse" icone="envoi">
                La LLC te verse
              </LienBouton>
              <LienBouton href="/llc/tresorerie/mouvement" genre="principal" icone="plus">
                Nouveau mouvement
              </LienBouton>
            </>
          ) : undefined
        }
      />
      {etats.length === 0 ? (
        <div className="bloc vide">
          <p>Ajoute le premier compte de la LLC : sa banque à l’étranger, ou Stripe.</p>
          <LienBouton href="/llc/tresorerie/compte" icone="plus">
            Ajouter un compte
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles chiffres={chiffres} />
          <section className="pile">
            <div className="ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <h2>Les comptes de la LLC</h2>
              <LienBouton href="/llc/tresorerie/compte" icone="plus">
                Ajouter un compte
              </LienBouton>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap: 16 }}>
              {etats.map((e) => (
                <CarteCompteLlc key={e.compte.id} compte={e.compte} etat={e.etat} />
              ))}
            </div>
          </section>
          <section className="pile">
            <h2>Derniers mouvements</h2>
            {lignes.length === 0 ? (
              <p className="sous">Aucun mouvement pour l’instant. Les paiements des factures de la LLC, les frais Stripe, les versements et ce que la LLC te verse s’afficheront ici.</p>
            ) : (
              <>
                <TableMouvements lignes={lignes.slice(0, AFFICHEES)} />
                {lignes.length > AFFICHEES && <p className="petit">Les {AFFICHEES} derniers mouvements sont affichés. Ouvre un compte pour voir tous les siens.</p>}
              </>
            )}
          </section>
        </>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Stripe est un compte comme les autres : le paiement y entre en entier, ses frais en sortent, puis Stripe verse le reste sur la banque de la LLC.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>L’écart, c’est ce que Rubis n’a pas encore noté sur un compte, par exemple des frais de la banque.</span>
      </p>
      <p className="remarque">
        <Icone nom="coche" taille={16} />
        <span>{HORS_CA}</span>
      </p>
    </>
  )
}
