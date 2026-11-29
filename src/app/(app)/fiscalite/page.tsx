import type { Metadata } from 'next'
import Link from 'next/link'
import { ChoixExercice } from '@/components/ChoixExercice'
import { ParMode } from '@/components/Encaissements'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, Message, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { dateFr, joursEntre } from '@/lib/calculs'
import { lireDeclarations, lireProfil, listerPaiements, premierExercice } from '@/lib/donnees'
import { impot, limiteG12, limiteG12bis, partPlafond, type Demarche } from '@/lib/fiscal'
import { da, taux } from '@/lib/format'
import { jourCourant } from '@/lib/jour'
import { MODES, PREUVES } from '@/lib/modes'
import { marquerDemarche } from './actions'

export const metadata: Metadata = { title: 'Fiscalité' }

// Nombre d'encaissements montrés avant « Afficher tout l'exercice ».
const APERCU = 7
// Une échéance passe en ambre quand il reste ce nombre de jours ou moins.
const PROCHE = 60

const jours = (n: number) => `${n} jour${n > 1 ? 's' : ''}`

function EtatDemarche({ faite, limite, jour, libelles }: { faite: boolean; limite?: string; jour: string; libelles: [string, string] }) {
  if (faite) return <Pastille genre="ok" icone="coche">{libelles[0]}</Pastille>
  if (!limite) return <Pastille genre="discret" icone="horloge">{libelles[1]}</Pastille>
  const dans = joursEntre(jour, limite)
  if (dans < 0) return <Pastille genre="alerte" icone="alerte">En retard de {jours(-dans)}</Pastille>
  return (
    <Pastille genre={dans <= PROCHE ? 'attention' : 'discret'} icone="horloge">
      {dans === 0 ? 'Aujourd’hui' : `Dans ${jours(dans)}`}
    </Pastille>
  )
}

export default async function Fiscalite({ searchParams }: { searchParams: Promise<{ exercice?: string; tout?: string; erreur?: string }> }) {
  const jour = await jourCourant()
  const [params, premier] = await Promise.all([searchParams, premierExercice()])
  const cetteAnnee = Number(jour.slice(0, 4))
  const debut = Math.min(premier ?? cetteAnnee, cetteAnnee)
  const demande = Number(params.exercice)
  const exercice = Number.isInteger(demande) && demande >= debut && demande <= cetteAnnee ? demande : cetteAnnee
  const exercices = Array.from({ length: cetteAnnee - debut + 1 }, (_, i) => cetteAnnee - i)
  const tout = params.tout === '1'

  const [paiements, profil, faites] = await Promise.all([
    listerPaiements(`${exercice}-01-01`, `${exercice}-12-31`),
    lireProfil(),
    lireDeclarations(exercice),
  ])

  const chiffre = paiements.reduce((a, p) => a + p.montant, 0)
  const tauxIfu = Number(profil.ifu_taux)
  const ifu = impot(chiffre, tauxIfu, profil.ifu_minimum)
  const part = partPlafond(chiffre, profil.plafond)
  const depasse = chiffre > profil.plafond
  const activite = profil.activites[0]
  const intitule = activite ? `${activite.nom}${activite.code ? ` (${activite.code})` : ''}` : profil.activite

  const chiffres: Chiffre[] = [
    { label: 'Chiffre d’affaires à déclarer', valeur: da(chiffre), note: 'Tout ce qui est encaissé, quel que soit le mode de paiement' },
    {
      label: 'IFU estimé',
      valeur: da(ifu.du),
      note: ifu.auMinimum ? `Minimum annuel. À ${taux(tauxIfu)} % : ${da(ifu.calcule)}` : `${taux(tauxIfu)} % du chiffre d’affaires encaissé`,
    },
    { label: 'CASNOS', valeur: da(profil.casnos), note: 'Forfait annuel' },
    depasse
      ? { label: 'Plafond du statut', valeur: `${part} %`, note: `Plafond de ${da(profil.plafond)} par an dépassé`, ton: 'alerte', icone: 'alerte' }
      : { label: 'Plafond du statut', valeur: `${part} %`, note: `de ${da(profil.plafond)} par an` },
  ]

  const demarches: { type: Demarche; titre: string; texte: string; limite?: string; libelles: [string, string]; action: string }[] = [
    {
      type: 'g12bis',
      titre: 'Déclaration définitive G12 bis',
      texte: `Chiffre d’affaires encaissé en ${exercice}. À déposer avant le ${dateFr(limiteG12bis(exercice))}.`,
      limite: limiteG12bis(exercice),
      libelles: ['Déposée', 'À déposer'],
      action: 'Marquer comme déposée',
    },
    {
      type: 'g12',
      titre: 'Déclaration prévisionnelle G12',
      texte: `Date limite en ${exercice} : le ${dateFr(limiteG12(exercice))}.`,
      limite: limiteG12(exercice),
      libelles: ['Déposée', 'À déposer'],
      action: 'Marquer comme déposée',
    },
    {
      type: 'casnos',
      titre: 'CASNOS',
      texte: `Forfait annuel de ${da(profil.casnos)}.`,
      libelles: ['Payée', 'À payer'],
      action: 'Marquer comme payée',
    },
  ]

  const affiches = tout ? paiements : paiements.slice(0, APERCU)
  const n = paiements.length

  return (
    <>
      <Entete
        titre="Fiscalité"
        sous={`Exercice ${exercice}.${intitule ? ` Déclaré sous l’activité de la carte : ${intitule}.` : ''}`}
        actions={
          <>
            <ChoixExercice exercice={exercice} exercices={exercices} />
            <a href={`/fiscalite/export?exercice=${exercice}`} className={classeBouton()} download>
              <Icone nom="telecharger" />
              Exporter le récapitulatif
            </a>
          </>
        }
      />
      {params.erreur && <Message genre="erreur">La démarche n’a pas pu être enregistrée. Réessaie.</Message>}
      <Tuiles chiffres={chiffres} />

      <div className="colonnes">
        <section className="moitie-col">
          <h2>Échéances</h2>
          <div className="liste aeree bloc">
            {demarches.map((d) => {
              const faite = Boolean(faites[d.type])
              return (
                <div key={d.type}>
                  <div className="deux-lignes" style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <span className="fort">{d.titre}</span>
                    <span className="petit" style={{ fontSize: 14 }}>
                      {d.texte}
                    </span>
                  </div>
                  <form action={marquerDemarche} className="ligne" style={{ gap: 8 }}>
                    <input type="hidden" name="exercice" value={exercice} />
                    <input type="hidden" name="type" value={d.type} />
                    <input type="hidden" name="faite" value={faite ? '0' : '1'} />
                    {tout && <input type="hidden" name="tout" value="1" />}
                    <EtatDemarche faite={faite} limite={d.limite} jour={jour} libelles={d.libelles} />
                    <button type="submit" className="lien-action" aria-label={faite ? `Annuler : ${d.titre}, ${d.libelles[0].toLowerCase()}` : `${d.action} : ${d.titre}`}>
                      {faite ? 'Annuler' : d.action}
                    </button>
                  </form>
                </div>
              )
            })}
          </div>
        </section>

        <section className="moitie-col" style={{ gap: 14 }}>
          <div className="pile" style={{ gap: 4 }}>
            <h2>Encaissé par mode de paiement</h2>
            <p className="note">Les trois modes entrent dans le chiffre d’affaires à déclarer.</p>
          </div>
          <ParMode paiements={paiements} />
        </section>
      </div>

      <section className="pile">
        <h2>Journal des encaissements</h2>
        {n === 0 ? (
          <p className="sous">Aucun encaissement enregistré en {exercice}.</p>
        ) : (
          <>
            <div className="tableau bloc">
              <table style={{ minWidth: 900 }}>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Facture</th>
                    <th scope="col">Client</th>
                    <th scope="col">Mode</th>
                    <th scope="col" className="num">
                      Montant
                    </th>
                    <th scope="col" className="num">
                      Droit de timbre
                    </th>
                    <th scope="col">Justificatif</th>
                  </tr>
                </thead>
                <tbody>
                  {affiches.map((p) => (
                    <tr key={p.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(p.date)}</td>
                      <td>
                        <Link href={`/factures/${p.facture_id}`} className="numero">
                          {p.facture_numero}
                        </Link>
                      </td>
                      <td className="fort">{p.client_nom}</td>
                      <td>
                        <span className="puce fort">{MODES[p.mode]}</span>
                      </td>
                      <td className="num fort">{da(p.montant)}</td>
                      <td className={p.timbre ? 'num' : 'num sous'}>{p.timbre ? da(p.timbre) : 'Aucun'}</td>
                      <td>
                        {p.justificatif ? (
                          <a href={`/justificatifs/${p.id}`} target="_blank" rel="noreferrer" className="lien-action">
                            <Icone nom="image" taille={16} />
                            {PREUVES[p.mode]}
                          </a>
                        ) : (
                          <Link href={`/paiements/${p.id}/justificatif?retour=fiscalite`} className={classeBouton('secondaire', 'bas')}>
                            <Icone nom="scan" />
                            Scanner
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="suite">
              <div>
                {affiches.length < n
                  ? `${affiches.length} encaissements affichés sur ${n}`
                  : `${n} encaissement${n > 1 ? 's' : ''} en ${exercice}`}
              </div>
              {n > APERCU && (
                <Link href={`/fiscalite?exercice=${exercice}${tout ? '' : '&tout=1'}`} className="lien-action" scroll={false}>
                  {tout ? 'Réduire la liste' : 'Afficher tout l’exercice'}
                </Link>
              )}
            </div>
          </>
        )}
      </section>

      <p className="note" style={{ maxWidth: '80ch' }}>
        Montants estimés à partir des encaissements enregistrés. À confirmer auprès de la recette des impôts ou d’un comptable.
      </p>
    </>
  )
}
