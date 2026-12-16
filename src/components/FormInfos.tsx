'use client'

import { useActionState, useState, type ReactNode } from 'react'
import type { ResultatScan } from '@/actions/scan'
import { enregistrerInfos } from '@/app/(app)/mes-informations/actions'
import { nombre, taux } from '@/lib/format'
import type { ChampsCarte } from '@/lib/lecture'
import type { Activite, Profil } from '@/lib/types'
import { ChoixLogo } from './ChoixLogo'
import { Champ, Entete, Icone, Message, classeBouton } from './ui'
import { ZoneScan, type Joint } from './ZoneScan'

// Champs que le scan de la carte peut remplir.
type CleCarte = 'nom' | 'activite' | 'adresse' | 'nif' | 'carte_numero' | 'carte_valide'

function Section({ titre, aide, children }: { titre: string; aide: string; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-titre">
        <h2>{titre}</h2>
        <p className="note">{aide}</p>
      </div>
      <div className="section-corps">{children}</div>
    </section>
  )
}

// `lecture` : la lecture automatique est activée, le bouton « Scanner ma carte » s'affiche.
export function FormInfos({ profil, lecture }: { profil: Profil; lecture: boolean }) {
  const [etat, action, enCours] = useActionState(enregistrerInfos, {})
  // Valeur affichée : la dernière saisie si elle existe, sinon ce qui est enregistré.
  const v = (cle: keyof Profil, format: (x: number) => string = String) => {
    const saisi = etat.valeurs?.[cle]
    if (saisi !== undefined) return saisi
    const valeur = profil[cle]
    return typeof valeur === 'number' ? format(valeur) : typeof valeur === 'string' ? valeur : ''
  }

  // Scan de la carte : les champs lus sont reposés dans le formulaire, avec la marque « Scan », jusqu'à l'enregistrement.
  const [lu, setLu] = useState<Partial<Record<CleCarte, string>>>({})
  const [versions, setVersions] = useState<Partial<Record<CleCarte, number>>>({})
  const [activitesLues, setActivitesLues] = useState<Activite[] | null>(null)
  const [joint, setJoint] = useState<Joint | null>(null)
  const activites = activitesLues ?? profil.activites
  // Un champ lu est recréé avec sa nouvelle valeur ; les autres gardent ce qui a été saisi.
  const cleDe = (cle: CleCarte) => `${cle}-${versions[cle] ?? 0}`
  const carte = (cle: CleCarte) => ({ defaultValue: lu[cle] ?? v(cle), scan: lu[cle] !== undefined })

  function surScan(resultat: ResultatScan, nouveau: Joint) {
    const c = (resultat.champs ?? {}) as Partial<ChampsCarte>
    const lus: Partial<Record<CleCarte, string>> = {}
    if (c.nom) lus.nom = c.nom
    if (c.adresse) lus.adresse = c.adresse
    if (c.nif) lus.nif = c.nif
    if (c.carte_numero) lus.carte_numero = c.carte_numero
    if (c.carte_valide) lus.carte_valide = c.carte_valide
    if (c.activites?.length) {
      lus.activite = c.activites[0].nom
      setActivitesLues(c.activites)
    }
    setLu(lus)
    setVersions((avant) => ({ ...avant, ...Object.fromEntries(Object.keys(lus).map((cle) => [cle, (avant[cle as CleCarte] ?? 0) + 1])) }))
    setJoint(nouveau)
  }

  return (
    <form action={action} className="pile" style={{ gap: 24 }} onSubmit={() => setLu({})}>
      {activitesLues && <input type="hidden" name="activites" value={JSON.stringify(activitesLues)} />}
      <Entete
        titre="Mes informations"
        sous="Elles apparaissent sur les devis et les factures."
        actions={
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer
          </button>
        }
      />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}

      <Section titre="Identité" aide="Reprise en tête de chaque devis et de chaque facture.">
        <Champ key={cleDe('nom')} id="nom" label="Nom et prénom" taille="moyen" maxLength={160} {...carte('nom')} />
        <Champ key={cleDe('activite')} id="activite" label="Activité" taille="moyen" maxLength={160} {...carte('activite')} />
        <Champ key={cleDe('adresse')} id="adresse" label="Adresse du lieu d’activité" taille="plein" maxLength={240} {...carte('adresse')} />
        <Champ id="telephone" label="Téléphone" taille="moyen" type="tel" placeholder="0555 00 00 00" defaultValue={v('telephone')} maxLength={40} />
        <Champ id="email" label="E-mail" taille="moyen" type="email" placeholder="nom@exemple.com" defaultValue={v('email')} maxLength={160} />
        <Champ key={cleDe('nif')} id="nif" label="NIF" placeholder="15 chiffres" maxLength={40} {...carte('nif')} />
        <Champ id="nin" label="NIN" maxLength={40} defaultValue={v('nin')} />
        <Champ id="article_imposition" label="Article d’imposition" maxLength={40} defaultValue={v('article_imposition')} />
        <Champ key={cleDe('carte_numero')} id="carte_numero" label="N° de carte auto-entrepreneur" maxLength={40} {...carte('carte_numero')} />
        <Champ key={cleDe('carte_valide')} id="carte_valide" label="Carte valide jusqu’au" type="date" {...carte('carte_valide')} />
        <ChoixLogo logo={profil.logo} />
      </Section>

      <Section titre="Activités de la carte" aide="L’activité choisie sert d’intitulé pour la déclaration du chiffre d’affaires.">
        {activites.length ? (
          <div className="liste bloc">
            {activites.map((a, i) => (
              <div key={a.code || a.nom}>
                <span className="fort">{a.nom}</span>
                <div className="ligne" style={{ gap: 8 }}>
                  {i === 0 && (
                    <span className="pastille">
                      <Icone nom="coche" taille={14} />
                      Utilisée pour la déclaration
                    </span>
                  )}
                  {a.code && <span className="puce fort">{a.code}</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="sous" style={{ flex: '1 1 100%' }}>
            Aucune activité enregistrée pour l’instant.
          </p>
        )}
        {lecture && (
          <div className="pile" style={{ flex: '1 1 100%' }}>
            <ZoneScan
              genre="carte"
              bouton="Scanner ma carte"
              document="Carte"
              titre="Carte scannée"
              texte={() => 'Les informations lues sur la carte sont reprises ci-dessus. Vérifie-les, puis enregistre.'}
              remplacer="Scanner de nouveau"
              joint={joint}
              surResultat={surScan}
            />
          </div>
        )}
      </Section>

      <Section titre="Paiement" aide="Coordonnées affichées en bas des factures, et timbre appliqué aux paiements en espèces.">
        <Champ id="banque" label="Banque" placeholder="Nom de la banque" defaultValue={v('banque')} maxLength={120} />
        <Champ id="rib" label="RIB" placeholder="20 chiffres" defaultValue={v('rib')} maxLength={40} />
        <Champ id="ordre_cheque" label="Chèques à l’ordre de" defaultValue={v('ordre_cheque')} maxLength={160} />
        <div className="legende">Droit de timbre sur les paiements en espèces</div>
        <Champ id="timbre_1" label="Jusqu’à 30 000 DA" unite="%" droite inputMode="decimal" defaultValue={v('timbre_1', taux)} />
        <Champ id="timbre_2" label="De 30 001 à 100 000 DA" unite="%" droite inputMode="decimal" defaultValue={v('timbre_2', taux)} />
        <Champ id="timbre_3" label="Au-delà de 100 000 DA" unite="%" droite inputMode="decimal" defaultValue={v('timbre_3', taux)} />
      </Section>

      <Section titre="Numérotation" aide="Chaque série se suit sans trou. Le prochain numéro continue la série en cours.">
        <Champ id="prefixe_devis" label="Préfixe des devis" taille="moyen" defaultValue={v('prefixe_devis')} maxLength={20} />
        <Champ id="prochain_devis" label="Prochain numéro de devis" taille="moyen" droite inputMode="numeric" defaultValue={v('prochain_devis')} />
        <Champ id="prefixe_facture" label="Préfixe des factures" taille="moyen" defaultValue={v('prefixe_facture')} maxLength={20} />
        <Champ id="prochain_facture" label="Prochain numéro de facture" taille="moyen" droite inputMode="numeric" defaultValue={v('prochain_facture')} />
      </Section>

      <Section titre="Conditions par défaut" aide="Proposées à chaque nouveau devis, modifiables au cas par cas.">
        <Champ id="mention_tva" label="Mention de TVA" taille="plein" defaultValue={v('mention_tva')} maxLength={240} />
        <Champ id="validite_jours" label="Validité d’un devis" unite="jours" droite inputMode="numeric" defaultValue={v('validite_jours')} />
        <Champ id="acompte_pct" label="Acompte à la commande" unite="%" droite inputMode="numeric" defaultValue={v('acompte_pct')} />
        <Champ id="delai_jours" label="Délai de paiement d’une facture" unite="jours" droite inputMode="numeric" defaultValue={v('delai_jours')} />
      </Section>

      <Section titre="Alertes" aide="Pour les abonnements annuels des clients, et pour la fin de leurs budgets Ads (Media planning, Rythme des budgets).">
        <Champ id="alerte_jours" label="Prévenir avant une échéance" taille="moyen" unite="jours" droite inputMode="numeric" defaultValue={v('alerte_jours')} />
        <Champ id="alerte_budget_jours" label="Prévenir avant la fin d’un budget Ads" taille="moyen" unite="jours" droite inputMode="numeric" defaultValue={v('alerte_budget_jours')} />
      </Section>

      <Section titre="Devises et refacturation" aide="Pour tes frais et tes abonnements clients en dollars, et pour compter en DA les dollars et les euros de tes projets. Change-les quand tu veux : les montants se recalculent.">
        <Champ id="taux_dollar" label="Taux du dollar (1 $ =)" taille="moyen" unite="DA" droite inputMode="decimal" placeholder="À saisir" defaultValue={v('taux_dollar', taux)} />
        <Champ id="taux_euro" label="Taux de l’euro (1 € =)" taille="moyen" unite="DA" droite inputMode="decimal" placeholder="À saisir" defaultValue={v('taux_euro', taux)} />
        <Champ id="frais_transaction" label="Frais de transaction" taille="moyen" unite="%" droite inputMode="decimal" defaultValue={v('frais_transaction', taux)} />
        <Champ id="marge_refacturation" label="Marge de refacturation" taille="moyen" unite="%" droite inputMode="decimal" defaultValue={v('marge_refacturation', taux)} />
        <Champ id="cout_dollar" label="Coût du dollar (1 $ =), pour Mes frais" taille="moyen" unite="DA" droite inputMode="decimal" placeholder="Comme le taux" defaultValue={v('cout_dollar', taux)} />
      </Section>

      <Section titre="Repères fiscaux" aide="Ils servent aux estimations de l’écran Fiscalité. À confirmer auprès de la recette des impôts ou d’un comptable.">
        <Champ id="ifu_taux" label="Taux de l’IFU" taille="moyen" unite="%" droite inputMode="decimal" defaultValue={v('ifu_taux', taux)} />
        <Champ id="ifu_minimum" montant label="Minimum de l’IFU par an" taille="moyen" unite="DA" droite inputMode="numeric" defaultValue={v('ifu_minimum', nombre)} />
        <Champ id="casnos" montant label="CASNOS par an" taille="moyen" unite="DA" droite inputMode="numeric" defaultValue={v('casnos', nombre)} />
      </Section>
    </form>
  )
}
