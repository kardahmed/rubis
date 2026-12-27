'use client'

import { ApercuPdf } from './ApercuPdf'
import Link from 'next/link'
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { autoEnregistrerDevis, enregistrerDevis } from '@/app/(app)/devis/actions'
import { ajouterAns, ajouterJours, calculerLigne, dateFr, ecrireRemise, estDate, jourDe, lireRemise, montantRemiseGlobale, totaux } from '@/lib/calculs'
import { da, lireEntier, lireMontant, nombre } from '@/lib/format'
import { ETAPE_VIDE, lirePlan, nomsEtapes, type EtapePlan } from '@/lib/plan'
import { parActivite } from '@/lib/codes-services'
import type { Activite, Client, DerniersPrix, Devis, Service } from '@/lib/types'
import { comparerContenus, marquesLignes, type ContenuDevis, type MarqueLigne, type SuiviDevis, type VersionDevis } from '@/lib/versions'
import { ANeuf } from './ANeuf'
import { ConfirmationDevis, type Reponse } from './ConfirmationDevis'
import { HistoriqueDevis } from './HistoriqueDevis'
import { ChoixServices } from './ChoixServices'
import { TableLignes, depuisService, ligneLibre, versSaisie, type LigneSaisie } from './Lignes'
import { PastilleDevis } from './pastilles'
import { Champ, Entete, Icone, Message, classeBouton } from './ui'

type AnnuelSaisie = { cle: number; nom: string; prix: string; cout: number }
type EtapeSaisie = EtapePlan & { cle: number }

type Props = {
  devis?: Devis
  clients: Client[]
  services: Service[]
  // Le dernier prix fait à chaque client pour chaque service, lu dans ses devis (27/12/2026).
  derniersPrix?: DerniersPrix
  // Les activités de la carte : le choix des services et le total par activité (10/12/2026).
  activites: Activite[]
  defauts: { acompte_pct: number; validite_jours: number; mention_tva: string }
  jour: string
  clientInitial?: string
  // Carte « Facturation », fournie par la page selon l'état du devis et ses factures.
  facturation?: ReactNode
  // Bouton « Facturer ce devis » de l'en-tête, tant que le devis accepté n'est pas facturé.
  actionFacturer?: ReactNode
  // Devis accepté mais pas encore facturé : il reste modifiable ; un changement le remet « à renvoyer ».
  rouvrable?: boolean
  // Où en est le devis sur la frise Devis › Envoyé › Accepté › Facturé › Payé.
  paye?: boolean
  // Versions envoyées, contenu de la dernière et historique (négociation, maquette validée le 06/12/2026).
  suivi?: SuiviDevis
}

function Etape({ etat, titre, note }: { etat: 'faite' | 'encours' | 'avenir'; titre: string; note?: string }) {
  return (
    <li className={etat}>
      <span className="rond">{etat === 'faite' && <Icone nom="coche" taille={14} />}</span>
      <div className="deux-lignes">
        <span className="fort">{titre}</span>
        {note && <span className="petit">{note}</span>}
      </div>
    </li>
  )
}

function Editeur({ devis, clients, services, derniersPrix, activites, defauts, jour, clientInitial, facturation, actionFacturer, rouvrable, suivi, paye }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerDevis, {})
  // Modifiable tant que le devis n'est pas facturé (demandé le 09/12/2026) ; refusé, il est clos.
  const fige = devis ? devis.statut === 'refuse' || (devis.statut === 'accepte' && !rouvrable) : false
  // « Accepté » et « Refusé » passent par une confirmation. Elle se ferme d'elle-même dès que l'envoi a répondu (nouvel état).
  const [confirmation, setConfirmation] = useState<{ reponse: Reponse; etat: typeof etat } | null>(null)
  const reponseAConfirmer = confirmation && confirmation.etat === etat ? confirmation.reponse : null
  const confirmer = (reponse: Reponse) => setConfirmation({ reponse, etat })

  const [clientId, setClientId] = useState(devis?.client_id ?? clientInitial ?? '')
  const [choix, setChoix] = useState(false)
  const [date, setDate] = useState(devis?.date ?? jour)
  const [valable, setValable] = useState(devis?.valable_jusqu ?? ajouterJours(jour, defauts.validite_jours))
  const [acompte, setAcompte] = useState(String(devis?.acompte_pct ?? defauts.acompte_pct))
  const [remiseTotal, setRemiseTotal] = useState(ecrireRemise(devis?.remise_type ?? null, devis?.remise_valeur ?? 0))
  const [echeance, setEcheance] = useState(devis?.premiere_echeance ?? '')
  const [lignes, setLignes] = useState<LigneSaisie[]>(() => versSaisie(devis?.lignes ?? []))
  const [annuels, setAnnuels] = useState<AnnuelSaisie[]>(() =>
    (devis?.annuels ?? []).map((a, i) => ({ cle: i, nom: a.nom, prix: nombre(a.prix_an), cout: a.cout_an })),
  )
  const [suivante, setSuivante] = useState(lignes.length + annuels.length)

  // Le plan, page 2 du PDF (maquette validée le 05/12/2026).
  const plan0 = devis?.plan ?? null
  const [avecPlan, setAvecPlan] = useState(Boolean(plan0))
  const [planTitre, setPlanTitre] = useState(plan0?.titre ?? '')
  const [planSous, setPlanSous] = useState(plan0?.sous_titre ?? '')
  const [planIntro, setPlanIntro] = useState(plan0?.intro ?? '')
  const [planLibelle, setPlanLibelle] = useState(plan0?.libelle ?? '')
  const [etapes, setEtapes] = useState<EtapeSaisie[]>(() => (plan0?.etapes ?? []).map((e, cle) => ({ ...e, cle })))
  const [prochaineEtape, setProchaineEtape] = useState(plan0?.etapes.length ?? 0)
  const [preparer, setPreparer] = useState((plan0?.preparer ?? []).join('\n'))
  const [preparerAvant, setPreparerAvant] = useState(plan0?.preparer_avant ?? '')
  const nomEtape = planLibelle.trim() || 'Étape'
  const noms = nomsEtapes(etapes, nomEtape)
  const ajouterEtape = () => {
    setEtapes((l) => [...l, { ...ETAPE_VIDE, cle: prochaineEtape }])
    setProchaineEtape((n) => n + 1)
  }
  const changerEtape = (cle: number, champ: keyof EtapePlan, valeur: string) =>
    setEtapes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: champ === 'date' ? valeur || null : valeur } : x)))

  const client = clients.find((c) => c.id === clientId)
  const lignesCalculees = lignes.map(calculerLigne)
  const t = totaux(lignesCalculees)
  // Remise sur le total : les prix des prestations ne bougent pas, elle s'écrit à la fin du devis.
  const remiseSaisie = lireRemise(remiseTotal)
  const remiseTotalDa = montantRemiseGlobale(t.total, remiseSaisie.type, remiseSaisie.valeur)
  const total = t.total - remiseTotalDa
  const totalAnnuel = annuels.reduce((a, x) => a + lireMontant(x.prix), 0)
  const pct = Math.min(100, lireMontant(acompte))
  const partAcompte = Math.round((total * pct) / 100)
  const echeanceEffective = echeance || (estDate(date) ? ajouterAns(date, 1) : '')

  // Plusieurs services d'un coup ; leurs éléments annuels suivent sur le devis.
  // Le prix et la description viennent du dernier devis de ce client, quand le service lui a déjà été vendu.
  const derniers = derniersPrix?.[clientId] ?? {}
  const ajouterServices = (liste: Service[]) => {
    let cle = suivante
    const nouvellesLignes = liste.map((s) => depuisService(s, cle++, derniers[s.id]))
    const noms = annuels.map((a) => a.nom)
    const nouveaux: { cle: number; nom: string; prix: string; cout: number }[] = []
    for (const s of liste)
      for (const e of s.service_elements)
        if (!noms.includes(e.nom) && !nouveaux.some((x) => x.nom === e.nom)) nouveaux.push({ cle: cle++, nom: e.nom, prix: nombre(e.prix_an), cout: e.cout_an })
    setLignes((l) => [...l, ...nouvellesLignes])
    setAnnuels((a) => [...a, ...nouveaux])
    setSuivante(cle)
  }
  // Le code de chaque ligne vient de son service ; le total par activité suit le devis.
  const codes = new Map(services.map((s) => [s.id, s.code]))
  const lignesCodees = lignes.map((l, i) => ({ code: (l.service_id && codes.get(l.service_id)) || '', montant: lignesCalculees[i].net }))
  const totalLignes = lignesCodees.reduce((s, l) => s + l.montant, 0)
  const repartition = parActivite(
    lignesCodees.map((l) => ({ ...l, montant: totalLignes ? Math.round((l.montant * total) / totalLignes) : 0 })),
    activites,
  )

  const planSaisi = avecPlan
    ? {
        titre: planTitre,
        sous_titre: planSous,
        intro: planIntro,
        libelle: planLibelle,
        etapes: etapes.map(({ date, titre, precision, detail, appel, libelle }) => ({ date, titre, precision, detail, appel, libelle })),
        preparer: preparer.split('\n'),
        preparer_avant: preparerAvant || null,
      }
    : null
  const mention = devis?.mention_tva ?? defauts.mention_tva
  const donnees = JSON.stringify({
    client_id: clientId,
    date,
    valable_jusqu: valable,
    acompte,
    remise_globale: remiseTotal,
    premiere_echeance: annuels.length ? echeanceEffective : '',
    mention_tva: mention,
    lignes: lignes.map(({ service_id, designation, description, quantite, unite, prix, remise }) => ({ service_id, designation, description, quantite, unite, prix, remise })),
    annuels: annuels.map(({ nom, prix, cout }) => ({ nom, prix, cout })),
    plan: planSaisi,
  })

  // Négociation : le devis tel qu'il sera enregistré, face à la dernière version envoyée au client.
  // Dès qu'il en diffère, une nouvelle version se prépare : les lignes changées sont marquées et l'historique le montre.
  const statut = devis?.statut
  const ouvert = statut === 'envoye' || statut === 'negociation'
  const versions = suivi?.versions ?? []
  const historique = suivi?.historique ?? []
  const derniere = ouvert || (statut === 'accepte' && rouvrable) ? (suivi?.derniere ?? null) : null
  const annuelsSaisis = annuels.map((a) => ({ nom: a.nom.trim().slice(0, 120), prix_an: lireMontant(a.prix) })).filter((a) => a.nom)
  const actuel: ContenuDevis = {
    date,
    valable_jusqu: estDate(valable) ? valable : null,
    acompte_pct: lireEntier(acompte, 50, 100),
    premiere_echeance: annuelsSaisis.length && estDate(echeanceEffective) ? echeanceEffective : null,
    mention_tva: mention,
    total,
    total_annuel: annuelsSaisis.reduce((a, x) => a + x.prix_an, 0),
    remise_type: remiseSaisie.type,
    remise_valeur: remiseSaisie.valeur,
    sous_total: t.total,
    remise_globale: remiseTotalDa,
    client_id: clientId,
    client_nom: client?.nom ?? '',
    lignes: lignesCalculees.filter((l) => l.designation),
    annuels: annuelsSaisis,
    plan: lirePlan(planSaisi),
  }
  const changements = derniere ? comparerContenus(derniere, actuel) : []
  const enPreparation = changements.length > 0
  const derniereVersion: VersionDevis | undefined = versions[versions.length - 1]
  const numeroPrepare = (derniereVersion?.numero ?? 0) + 1
  const marques: Record<number, MarqueLigne> = {}
  if (derniere) marquesLignes(derniere, lignesCalculees).forEach((m, i) => m && (marques[lignes[i].cle] = m))
  const lignesMarquees = Object.values(marques)

  // Notes du suivi. « Envoyé » : la version partie avant la négociation (ou la dernière, sans négociation).
  // « En négociation » : la dernière version envoyée pendant, sinon le jour de la première demande.
  const premiereDemande = historique.find((e) => e.type === 'negociation')
  const debutNego = premiereDemande ? Date.parse(premiereDemande.quand) : Infinity
  const avantNego = versions.filter((v) => Date.parse(v.envoyee_le) <= debutNego)
  const pendantNego = versions.filter((v) => Date.parse(v.envoyee_le) > debutNego)
  const jourVersion = (v: VersionDevis) => dateFr(jourDe(v.envoyee_le))
  const envoyee = avantNego[avantNego.length - 1]
  const renvoyee = pendantNego[pendantNego.length - 1]
  const notes = {
    envoye: envoyee ? `Version ${envoyee.numero}, le ${jourVersion(envoyee)}` : devis?.envoye_le ? `Le ${dateFr(devis.envoye_le)}` : undefined,
    negocie: statut === 'negociation' || Boolean(premiereDemande),
    negociation: renvoyee
      ? `Version ${renvoyee.numero} envoyée le ${jourVersion(renvoyee)}`
      : premiereDemande
        ? `Depuis le ${dateFr(premiereDemande.jour ?? jourDe(premiereDemande.quand))}`
        : undefined,
    reponse: devis?.repondu_le ? (derniereVersion ? `Version ${derniereVersion.numero}, le ${dateFr(devis.repondu_le)}` : `Le ${dateFr(devis.repondu_le)}`) : undefined,
  }

  // Enregistrement automatique, un instant après la dernière frappe. Un devis accepté ne s'enregistre
  // que s'il a vraiment changé : il redevient alors « à renvoyer ».
  const [sauve, setSauve] = useState<{ donnees: string; heure?: string; erreur?: string }>(() => ({ donnees }))
  const enregistreAuto = useRef(sauve.donnees)
  const aSauver = Boolean(devis) && !fige && donnees !== sauve.donnees && (statut !== 'accepte' || enPreparation)
  useEffect(() => {
    if (!devis || !aSauver) return
    const minuteur = setTimeout(async () => {
      enregistreAuto.current = donnees
      const r = await autoEnregistrerDevis(devis.id, donnees)
      setSauve((avant) => (enregistreAuto.current === donnees ? { donnees, heure: r.ok ?? avant.heure, erreur: r.erreur } : avant))
    }, 1500)
    return () => clearTimeout(minuteur)
  }, [devis, aSauver, donnees])
  const etatSauve = !devis
    ? null
    : sauve.erreur
      ? sauve.erreur
      : aSauver
        ? 'Enregistrement…'
        : sauve.heure
          ? `Enregistré à ${sauve.heure}`
          : null

  const bouton = (intention: string, label: string, genre: 'principal' | 'secondaire' | 'nu' = 'secondaire', icone?: 'coche' | 'envoi') => (
    <button type="submit" name="intention" value={intention} className={classeBouton(genre)} disabled={enCours}>
      {icone && <Icone nom={icone} />}
      {label}
    </button>
  )
  // Où en est la facturation : rien, des brouillons, une partie validée, tout validé.
  const nbFactures = devis?.nb_factures ?? 0
  const nbValidees = devis?.nb_validees ?? 0
  const s = (n: number) => (n > 1 ? 's' : '')
  const noteFacture =
    nbFactures === 0
      ? undefined
      : nbValidees === 0
        ? `${nbFactures} brouillon${s(nbFactures)}, aucune facture validée`
        : nbValidees < nbFactures
          ? `${nbValidees} facture${s(nbValidees)} validée${s(nbValidees)} sur ${nbFactures}`
          : nbFactures === 1
            ? (devis?.facture_numero ?? undefined)
            : `${nbFactures} factures validées`

  return (
    <form action={action} className="pile" style={{ gap: 24 }}>
      {devis && <input type="hidden" name="id" value={devis.id} />}
      <input type="hidden" name="donnees" value={donnees} />
      <Entete
        retour={{ href: '/devis', label: 'Devis' }}
        titre={devis ? `Devis ${devis.numero}` : 'Nouveau devis'}
        etiquette={statut && <PastilleDevis statut={statut} />}
        sous={
          devis
            ? `${devis.client_nom}, créé le ${dateFr(jourDe(devis.created_at))}${enPreparation ? `, version ${numeroPrepare} à envoyer` : ''}${etatSauve ? ` · ${etatSauve}` : ''}`
            : 'Il prend son numéro au premier enregistrement.'
        }
        actions={
          <>
            {devis && (
              <ApercuPdf href={`/devis/${devis.id}/pdf`} nom={`Devis ${devis.numero}`} />
            )}
            {!devis && bouton('enregistrer', 'Enregistrer le devis', 'principal', 'coche')}
            {devis && (statut === 'brouillon' || enPreparation) &&
              bouton('envoyer', statut === 'brouillon' && !enPreparation ? 'Envoyer' : `Envoyer la version ${numeroPrepare}`, 'secondaire', 'envoi')}
            {devis && (statut === 'brouillon' || ouvert || (statut === 'accepte' && enPreparation)) && (
              <>
                <button type="button" className={classeBouton()} onClick={() => confirmer('refuser')} disabled={enCours}>
                  Refusé
                </button>
                <button type="button" className={classeBouton('principal')} onClick={() => confirmer('accepter')} disabled={enCours}>
                  <Icone nom="coche" />
                  Accepté
                </button>
              </>
            )}
            {statut === 'accepte' && !enPreparation && actionFacturer}
          </>
        }
      />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}
      {devis && statut !== 'refuse' && (
        <ol className="frise" aria-label="Où en est le devis">
          {['Devis', 'Envoyé', 'Accepté', 'Facturé', 'Payé'].map((nom, i) => {
            const rang = paye ? 4 : (devis.nb_validees ?? 0) > 0 ? 3 : statut === 'accepte' ? 2 : statut === 'brouillon' ? 0 : 1
            return (
              <li key={nom} className={i < rang ? 'faite' : i === rang ? 'encours' : undefined}>
                {i < rang ? <Icone nom="coche" taille={14} /> : <span>{i + 1}</span>}
                {nom}
              </li>
            )
          })}
        </ol>
      )}

      <div className="colonnes">
        <div className="principal-col">
          <section className="pile">
            <h2>Client et dates</h2>
            {clients.length === 0 ? (
              <div className="bloc vide">
                <p>Il faut d’abord un client pour préparer un devis.</p>
                <Link href="/clients/nouveau" className={classeBouton()}>
                  <Icone nom="plus" />
                  Nouveau client
                </Link>
              </div>
            ) : client && !choix ? (
              <div className="bloc carte-client">
                <div className="deux-lignes">
                  <span className="fort">{client.nom}</span>
                  <span className="petit">{[client.contact, client.adresse].filter(Boolean).join(', ')}</span>
                </div>
                {!fige && (
                  <button type="button" className="btn nu" onClick={() => setChoix(true)}>
                    Changer de client
                  </button>
                )}
              </div>
            ) : (
              <select
                className="choix"
                aria-label="Client du devis"
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value)
                  setChoix(false)
                }}
              >
                <option value="">Choisir un client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            )}
            <div className="rangee">
              <Champ id="date" label="Date du devis" type="date" value={date} disabled={fige} onChange={(e) => setDate(e.target.value)} />
              <Champ id="valable" label="Valable jusqu’au" type="date" value={valable} disabled={fige} onChange={(e) => setValable(e.target.value)} />
            </div>
          </section>

          <section className="pile">
            <h2>Services</h2>
            <TableLignes
              libre
              codes={codes}
              lignes={lignes}
              fige={fige}
              marques={marques}
              changer={(cle, champ, valeur) => setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))}
              retirer={(cle) => setLignes((l) => l.filter((x) => x.cle !== cle))}
            />
            {!fige && (
              <div className="ajouts">
                <button
                  type="button"
                  className={classeBouton('nu', 'bas')}
                  onClick={() => {
                    setLignes((l) => [...l, ligneLibre(suivante)])
                    setSuivante((n) => n + 1)
                  }}
                >
                  <Icone nom="plus" />
                  Ajouter une ligne
                </button>
              </div>
            )}
            {!fige && <ChoixServices services={services} activites={activites} derniers={derniers} ajouter={ajouterServices} />}
            {lignes.length > 0 && [...repartition.keys()].some((k) => k) && (
              <div className="pile carte" style={{ gap: 8, maxWidth: 620 }}>
                <h3 style={{ margin: 0 }}>Par activité</h3>
                {[...activites.filter((a) => repartition.has(a.code)).map((a) => [`${a.code} · ${a.nom}`, repartition.get(a.code)!] as const), ...(repartition.has('') ? [['Lignes sans activité', repartition.get('')!] as const] : [])].map(([nom, m]) => (
                  <div key={nom} className="cle-valeur">
                    <span>{nom}</span>
                    <span>{da(m)}</span>
                  </div>
                ))}
                <span className="petit">C’est cette répartition que la facture reprend.</span>
              </div>
            )}
            {lignesMarquees.length > 0 && (
              <p className="remarque">
                <Icone nom="info" taille={16} />
                <span>
                  Les lignes marquées «&nbsp;{lignesMarquees.some((m) => m.etat === 'ajoute') ? (lignesMarquees.some((m) => m.etat === 'modifie') ? 'Modifié » ou «\u00a0Ajouté' : 'Ajouté') : 'Modifié'}&nbsp;» ont changé depuis la version {derniereVersion?.numero}. Leurs changements partent avec la version {numeroPrepare} quand tu la marques comme envoyée.
                </span>
              </p>
            )}
            <div className="rangee" style={{ alignItems: 'flex-end' }}>
              <Champ
                id="remise_total"
                label="Remise sur le total"
                taille="court"
                droite
                placeholder="% ou DA"
                value={remiseTotal}
                disabled={fige}
                onChange={(e) => setRemiseTotal(e.target.value)}
              />
              <p style={{ flex: '2 1 260px', marginBottom: 12 }}>
                {remiseTotalDa > 0
                  ? `Les prix des prestations restent les mêmes : ${da(t.total)}, moins ${da(remiseTotalDa)} de remise, soit ${da(total)}.`
                  : 'Les prix des prestations restent les mêmes : la remise s’écrit à la fin du devis.'}
              </p>
            </div>
          </section>

          {annuels.length > 0 && (
            <section className="tuile serree">
              <div className="pile" style={{ gap: 4 }}>
                <h2>Paiements annuels</h2>
                <p className="note">Le client les paie chaque année, en plus du projet.</p>
              </div>
              <div className="tableau serre bloc">
                <table style={{ minWidth: 440 }}>
                  <thead>
                    <tr>
                      <th scope="col">Élément</th>
                      <th scope="col" className="num" style={{ width: 190 }}>
                        Prix par an (DA)
                      </th>
                      {!fige && <th scope="col" aria-label="Retirer" style={{ width: 60 }} />}
                    </tr>
                  </thead>
                  <tbody>
                    {annuels.map((a) => (
                      <tr key={a.cle}>
                        <td className="fort">{a.nom}</td>
                        <td>
                          <input
                            className="saisie droite"
                            aria-label={`Prix par an, ${a.nom}`}
                            inputMode="numeric"
                            value={a.prix}
                            disabled={fige}
                            onChange={(e) => setAnnuels((l) => l.map((x) => (x.cle === a.cle ? { ...x, prix: e.target.value } : x)))}
                          />
                        </td>
                        {!fige && (
                          <td>
                            <button type="button" className="btn-icone" aria-label={`Retirer ${a.nom}`} onClick={() => setAnnuels((l) => l.filter((x) => x.cle !== a.cle))}>
                              <Icone nom="croix" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Total par an</td>
                      <td className="num">{da(totalAnnuel)}</td>
                      {!fige && <td />}
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="rangee" style={{ alignItems: 'flex-end' }}>
                <Champ id="echeance" label="Première échéance" taille="court" type="date" value={echeanceEffective} disabled={fige} onChange={(e) => setEcheance(e.target.value)} />
                <p className="note" style={{ flex: '2 1 260px', marginBottom: 12 }}>
                  Un an après le devis par défaut. Chaque échéance apparaît ensuite dans Abonnements.
                </p>
              </div>
            </section>
          )}

          {devis && enPreparation && (statut === 'envoye' || statut === 'negociation' || statut === 'accepte') && (
            <section className="pile">
              <h2>
                Demande du client <span className="petit">(facultatif)</span>
              </h2>
              <textarea name="demande" rows={3} maxLength={1000} aria-label="Demande du client" placeholder="Ce que le client a demandé, s’il y a lieu" />
              <p className="petit">Si tu l’écris, elle part dans l’historique avec la version {numeroPrepare}.</p>
            </section>
          )}

          <section className="pile">
            <h2>Conditions</h2>
            <div className="rangee" style={{ alignItems: 'flex-end' }}>
              <Champ id="acompte" label="Acompte à la commande" taille="court" unite="%" droite inputMode="numeric" value={acompte} disabled={fige} onChange={(e) => setAcompte(e.target.value)} />
              <p style={{ flex: '2 1 260px', marginBottom: 12 }}>
                Soit {da(partAcompte)} à la commande, puis {da(total - partAcompte)} à la livraison.
              </p>
            </div>
            <p className="note">
              Paiement par virement, par chèque ou en espèces.
            </p>
          </section>

          <section className="pile">
            <h2>Plan</h2>
            <label className="option-plan">
              <input
                type="checkbox"
                checked={avecPlan}
                disabled={fige}
                onChange={(e) => {
                  setAvecPlan(e.target.checked)
                  if (e.target.checked && !etapes.length) ajouterEtape()
                }}
              />
              <span className="deux-lignes">
                <span className="fort">Ajouter le plan en page 2 du PDF</span>
                <span className="petit">Le client reçoit le devis, puis le plan sur une page à part.</span>
              </span>
            </label>
            {avecPlan && (
              <>
                <div className="rangee">
                  <Champ id="plan_titre" label="Titre du plan" taille="plein" maxLength={120} value={planTitre} disabled={fige} onChange={(e) => setPlanTitre(e.target.value)} />
                </div>
                <div className="rangee">
                  <Champ id="plan_sous_titre" label="Sous-titre" taille="plein" maxLength={200} placeholder="Le lieu et les dates, par exemple" value={planSous} disabled={fige} onChange={(e) => setPlanSous(e.target.value)} />
                </div>
                <div className="champ plein">
                  <label htmlFor="plan_intro">Introduction</label>
                  <textarea id="plan_intro" className="saisie" rows={3} maxLength={800} value={planIntro} disabled={fige} onChange={(e) => setPlanIntro(e.target.value)} />
                </div>
                <div className="rangee" style={{ alignItems: 'flex-end' }}>
                  <Champ id="plan_libelle" label="Nom de chaque étape" taille="court" maxLength={30} placeholder="Étape" value={planLibelle} disabled={fige} onChange={(e) => setPlanLibelle(e.target.value)} />
                  <p className="petit" style={{ flex: '2 1 260px', marginBottom: 12 }}>
                    Sur le PDF : « {nomEtape} 1 », « {nomEtape} 2 »… Une étape peut avoir son propre nom.
                  </p>
                </div>
                <h3 className="titre-etapes">Étapes</h3>
                <ol className="etapes-plan">
                  {etapes.map((e, i) => (
                    <li key={e.cle} className="etape-plan">
                      <div className="tete">
                        <span className="fort">{noms[i]}</span>
                        {!fige && (
                          <button type="button" className="btn-icone" aria-label={`Retirer ${noms[i].toLowerCase()}`} onClick={() => setEtapes((l) => l.filter((x) => x.cle !== e.cle))}>
                            <Icone nom="croix" />
                          </button>
                        )}
                      </div>
                      <div className="rangee">
                        <Champ id={`etape_libelle_${e.cle}`} label="Nom de l’étape" taille="court" maxLength={30} placeholder={nomEtape} value={e.libelle ?? ''} disabled={fige} onChange={(ev) => changerEtape(e.cle, 'libelle', ev.target.value)} />
                        <Champ id={`etape_date_${e.cle}`} label="Date" type="date" taille="court" value={e.date ?? ''} disabled={fige} onChange={(ev) => changerEtape(e.cle, 'date', ev.target.value)} />
                        <Champ id={`etape_titre_${e.cle}`} label="Titre" maxLength={80} value={e.titre} disabled={fige} onChange={(ev) => changerEtape(e.cle, 'titre', ev.target.value)} />
                        <Champ id={`etape_precision_${e.cle}`} label="Durée ou précision" taille="court" maxLength={40} value={e.precision} disabled={fige} onChange={(ev) => changerEtape(e.cle, 'precision', ev.target.value)} />
                      </div>
                      <div className="champ plein">
                        <label htmlFor={`etape_detail_${e.cle}`}>Détail</label>
                        <textarea id={`etape_detail_${e.cle}`} className="saisie basse" rows={2} maxLength={400} value={e.detail} disabled={fige} onChange={(ev) => changerEtape(e.cle, 'detail', ev.target.value)} />
                      </div>
                      <div className="rangee">
                        <Champ id={`etape_appel_${e.cle}`} label="Appel à l’action" taille="plein" maxLength={160} value={e.appel} disabled={fige} onChange={(ev) => changerEtape(e.cle, 'appel', ev.target.value)} />
                      </div>
                    </li>
                  ))}
                </ol>
                {!fige && (
                  <div>
                    <button type="button" className={classeBouton('nu')} onClick={ajouterEtape}>
                      <Icone nom="plus" />
                      Ajouter une étape
                    </button>
                  </div>
                )}
                <div className="rangee" style={{ alignItems: 'flex-start' }}>
                  <div className="champ" style={{ flex: '3 1 320px' }}>
                    <label htmlFor="plan_preparer">À préparer par le client</label>
                    <textarea id="plan_preparer" className="saisie" rows={4} maxLength={2000} placeholder="Un élément par ligne" value={preparer} disabled={fige} onChange={(e) => setPreparer(e.target.value)} />
                  </div>
                  <Champ id="plan_preparer_avant" label="Avant le" type="date" taille="court" value={preparerAvant} disabled={fige} onChange={(e) => setPreparerAvant(e.target.value)} />
                </div>
              </>
            )}
            <p className="petit">{avecPlan ? 'Décoche la case pour un devis sans plan : le PDF garde alors une seule page.' : 'Sans la case cochée, le PDF garde une seule page : le devis.'}</p>
          </section>
        </div>

        <aside className="cote" aria-label="Résumé du devis">
          <div className="tuile">
            <div className="deux-lignes">
              <span className="chiffre-titre">Total du devis</span>
              <span className="chiffre-grand">{da(total)}</span>
              {enPreparation && derniere && derniereVersion && derniere.total !== total && (
                <span className="petit total-avant">
                  Version {derniereVersion.numero} : {da(derniere.total)}
                </span>
              )}
              <span className="petit">TVA non applicable</span>
            </div>
            <hr />
            <div className="cle-valeur">
              <span>Sous-total</span>
              <span>{da(t.brut)}</span>
            </div>
            <div className="cle-valeur">
              <span>Remises</span>
              <span>{t.remise + remiseTotalDa ? `− ${da(t.remise + remiseTotalDa)}` : da(0)}</span>
            </div>
            <hr />
            <div className="cle-valeur">
              <span>Acompte à la commande</span>
              <span>{da(partAcompte)}</span>
            </div>
            <div className="cle-valeur">
              <span>Solde à la livraison</span>
              <span>{da(total - partAcompte)}</span>
            </div>
            <hr />
            <div className="cle-valeur">
              <span>PDF</span>
              <span>{avecPlan ? '2 pages : le devis, puis le plan' : '1 page'}</span>
            </div>
            {annuels.length > 0 && (
              <>
                <hr />
                <div className="cle-valeur">
                  <div className="deux-lignes">
                    <span>Puis chaque année</span>
                    {echeanceEffective && <span className="petit">à partir du {dateFr(echeanceEffective)}</span>}
                  </div>
                  <span>{da(totalAnnuel)}</span>
                </div>
              </>
            )}
          </div>

          {devis && (
            <div className="pile carte">
              <h2>Suivi</h2>
              <ol className="etapes">
                <Etape etat={statut === 'brouillon' ? 'encours' : 'faite'} titre="Brouillon" note={`Créé le ${dateFr(jourDe(devis.created_at))}`} />
                <Etape etat={statut === 'envoye' ? 'encours' : statut === 'brouillon' ? 'avenir' : 'faite'} titre="Envoyé" note={notes.envoye} />
                {notes.negocie && <Etape etat={statut === 'negociation' ? 'encours' : 'faite'} titre="En négociation" note={notes.negociation} />}
                {statut === 'refuse' ? (
                  <Etape etat="encours" titre="Refusé" note={notes.reponse} />
                ) : (
                  <>
                    <Etape etat={statut === 'accepte' ? (nbFactures ? 'faite' : 'encours') : 'avenir'} titre="Accepté" note={statut === 'accepte' ? notes.reponse : undefined} />
                    <Etape etat={nbFactures ? 'encours' : 'avenir'} titre="Facturé" note={noteFacture} />
                  </>
                )}
              </ol>
            </div>
          )}
          {devis && facturation}
          {devis && <HistoriqueDevis devisId={devis.id} entrees={historique} attente={enPreparation ? { numero: numeroPrepare, changements } : null} />}
        </aside>
      </div>
      {devis && reponseAConfirmer && (
        <ConfirmationDevis
          reponse={reponseAConfirmer}
          numero={devis.numero}
          client={client?.nom ?? devis.client_nom}
          version={derniereVersion}
          avecAbonnement={annuelsSaisis.length > 0}
          enCours={enCours}
          fermer={() => setConfirmation(null)}
        />
      )}
    </form>
  )
}

// Nouveau devis : le formulaire repart de zéro après l'enregistrement.
export function EditeurDevis(props: Props) {
  if (props.devis) return <Editeur {...props} />
  return (
    <ANeuf>
      <Editeur {...props} />
    </ANeuf>
  )
}
