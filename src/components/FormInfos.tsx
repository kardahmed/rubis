'use client'

import { useActionState, type ReactNode } from 'react'
import { enregistrerInfos } from '@/app/(app)/mes-informations/actions'
import { nombre, taux } from '@/lib/format'
import type { Profil } from '@/lib/types'
import { Champ, Entete, Icone, Message, classeBouton } from './ui'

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

export function FormInfos({ profil }: { profil: Profil }) {
  const [etat, action, enCours] = useActionState(enregistrerInfos, {})
  // Valeur affichée : la dernière saisie si elle existe, sinon ce qui est enregistré.
  const v = (cle: keyof Profil, format: (x: number) => string = String) => {
    const saisi = etat.valeurs?.[cle]
    if (saisi !== undefined) return saisi
    const valeur = profil[cle]
    return typeof valeur === 'number' ? format(valeur) : typeof valeur === 'string' ? valeur : ''
  }

  return (
    <form action={action} className="pile" style={{ gap: 24 }}>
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
        <Champ id="nom" label="Nom et prénom" taille="moyen" defaultValue={v('nom')} maxLength={160} />
        <Champ id="activite" label="Activité" taille="moyen" defaultValue={v('activite')} maxLength={160} />
        <Champ id="adresse" label="Adresse du lieu d’activité" taille="plein" defaultValue={v('adresse')} maxLength={240} />
        <Champ id="telephone" label="Téléphone" taille="moyen" type="tel" placeholder="0555 00 00 00" defaultValue={v('telephone')} maxLength={40} />
        <Champ id="email" label="E-mail" taille="moyen" type="email" placeholder="nom@exemple.com" defaultValue={v('email')} maxLength={160} />
        <Champ id="nif" label="NIF" placeholder="15 chiffres" defaultValue={v('nif')} maxLength={40} />
        <Champ id="carte_numero" label="N° de carte auto-entrepreneur" defaultValue={v('carte_numero')} maxLength={40} />
        <Champ id="carte_valide" label="Carte valide jusqu’au" type="date" defaultValue={v('carte_valide')} />
      </Section>

      <Section
        titre="Activités de la carte"
        aide="L’activité choisie sert d’intitulé pour la déclaration du chiffre d’affaires."
      >
        {profil.activites.length ? (
          <div className="liste bloc">
            {profil.activites.map((a, i) => (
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
          <p className="sous">Aucune activité enregistrée pour l’instant.</p>
        )}
      </Section>

      <Section
        titre="Paiement"
        aide="Coordonnées affichées en bas des factures, et timbre appliqué aux paiements en espèces."
      >
        <Champ id="banque" label="Banque" placeholder="Nom de la banque" defaultValue={v('banque')} maxLength={120} />
        <Champ id="rib" label="RIB" placeholder="20 chiffres" defaultValue={v('rib')} maxLength={40} />
        <Champ id="ordre_cheque" label="Chèques à l’ordre de" defaultValue={v('ordre_cheque')} maxLength={160} />
        <div className="legende">Droit de timbre sur les paiements en espèces</div>
        <Champ id="timbre_1" label="Jusqu’à 30 000 DA" unite="%" droite inputMode="decimal" defaultValue={v('timbre_1', taux)} />
        <Champ id="timbre_2" label="De 30 001 à 100 000 DA" unite="%" droite inputMode="decimal" defaultValue={v('timbre_2', taux)} />
        <Champ id="timbre_3" label="Au-delà de 100 000 DA" unite="%" droite inputMode="decimal" defaultValue={v('timbre_3', taux)} />
      </Section>

      <Section
        titre="Numérotation"
        aide="Chaque série se suit sans trou. Le prochain numéro continue la série en cours."
      >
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

      <Section titre="Alertes" aide="Pour les abonnements annuels des clients.">
        <Champ id="alerte_jours" label="Prévenir avant une échéance" taille="moyen" unite="jours" droite inputMode="numeric" defaultValue={v('alerte_jours')} />
        <div className="champ moyen" aria-hidden="true" />
      </Section>

      <Section
        titre="Repères fiscaux"
        aide="Ils servent aux estimations de l’écran Fiscalité. À confirmer auprès de la recette des impôts ou d’un comptable."
      >
        <Champ id="ifu_taux" label="Taux de l’IFU" taille="moyen" unite="%" droite inputMode="decimal" defaultValue={v('ifu_taux', taux)} />
        <Champ id="ifu_minimum" label="Minimum de l’IFU par an" taille="moyen" unite="DA" droite inputMode="numeric" defaultValue={v('ifu_minimum', nombre)} />
        <Champ id="casnos" label="CASNOS par an" taille="moyen" unite="DA" droite inputMode="numeric" defaultValue={v('casnos', nombre)} />
        <Champ id="plafond" label="Plafond du chiffre d’affaires par an" taille="moyen" unite="DA" droite inputMode="numeric" defaultValue={v('plafond', nombre)} />
      </Section>
    </form>
  )
}
