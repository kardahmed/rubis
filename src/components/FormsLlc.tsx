'use client'

// LLC (partie 3, maquette du 05/12/2026) : ses informations et ses clients.
import Link from 'next/link'
import { useActionState, type ReactNode } from 'react'
import { creerClientLlc, enregistrerLlc, modifierClientLlc } from '@/app/(app)/llc/actions'
import { DEVISES_LLC, PAIEMENTS_LLC, PAYS, numeroSuivant, type ClientLlc, type Llc } from '@/lib/llc'
import { ANeuf } from './ANeuf'
import { Champ, Entete, Icone, Message, Segment, classeBouton } from './ui'

// Les pays proposés pendant la saisie ; on peut en écrire un autre.
function ListePays() {
  return (
    <datalist id="pays-llc">
      {PAYS.map((p) => (
        <option key={p} value={p} />
      ))}
    </datalist>
  )
}

function Section({ titre, aide, children }: { titre: string; aide?: string; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-titre">
        <h2>{titre}</h2>
        {aide && <p className="note">{aide}</p>}
      </div>
      <div className="section-corps">{children}</div>
    </section>
  )
}

function Zone({ id, label, valeur, aide }: { id: string; label: string; valeur: string; aide: string }) {
  return (
    <div className="champ plein">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} name={id} className="saisie" rows={3} maxLength={600} placeholder={aide} defaultValue={valeur} />
    </div>
  )
}

// Les informations de la LLC : ce qui va sur ses factures. L'EIN et les coordonnées bancaires, il les tape lui-même.
export function FormInfosLlc({ llc }: { llc: Llc }) {
  const [etat, action, enCours] = useActionState(enregistrerLlc, {})
  const v = (cle: keyof Llc) => String(etat.valeurs?.[cle] ?? llc[cle])
  return (
    <form action={action} className="pile" style={{ gap: 24 }}>
      <Entete
        titre="Informations de la LLC"
        sous="Ce qui apparaît sur les factures de la LLC."
        actions={
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer
          </button>
        }
      />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}
      <Section titre="La LLC" aide="Reprise en tête de chaque facture de la LLC.">
        <Champ id="nom" label="Nom de la LLC" taille="moyen" maxLength={160} placeholder="Le nom enregistré de ta LLC" defaultValue={v('nom')} required />
        <Champ id="pays" label="Pays" taille="moyen" list="pays-llc" maxLength={80} defaultValue={v('pays')} />
        <Champ id="adresse" label="Adresse" taille="plein" maxLength={240} placeholder="Numéro, rue, ville, État" defaultValue={v('adresse')} />
        <Champ id="email" label="E-mail" taille="moyen" type="email" maxLength={160} placeholder="Celui que voient tes clients" defaultValue={v('email')} />
        <Champ id="telephone" label="Téléphone" taille="moyen" type="tel" maxLength={40} placeholder="Facultatif" defaultValue={v('telephone')} />
        <Champ id="ein" label="Numéro fiscal (EIN)" taille="moyen" maxLength={40} placeholder="Facultatif" defaultValue={v('ein')} />
        <div className="champ moyen" aria-hidden="true" />
        <ListePays />
      </Section>
      <Section titre="Pour être payé" aide="Sur les factures payées par virement, selon leur devise.">
        <Zone id="virement_usd" label="Coordonnées pour un virement en dollars" valeur={v('virement_usd')} aide="Banque, titulaire, numéro de compte, routing, SWIFT" />
        <Zone id="virement_eur" label="Coordonnées pour un virement en euros" valeur={v('virement_eur')} aide="Titulaire, IBAN, BIC" />
        <p className="remarque" style={{ flex: '1 1 100%' }}>
          <Icone nom="horloge" taille={16} />
          <span>Stripe sera relié plus tard. En attendant, tu colles le lien de paiement Stripe sur chaque facture.</span>
        </p>
      </Section>
      <Section titre="Factures de la LLC" aide="Leur série est à part : elle ne se mélange pas avec celle de l’auto-entreprise (FAC…). Elle se suit sans trou.">
        <Champ id="prefixe" label="Début des numéros" taille="moyen" maxLength={20} defaultValue={v('prefixe')} required />
        <Champ id="prochain" label="Prochain numéro" taille="moyen" droite inputMode="numeric" defaultValue={v('prochain')} />
        <p className="remarque" style={{ flex: '1 1 100%' }}>
          <Icone nom="info" taille={16} />
          <span>
            La prochaine facture de la LLC portera le numéro {numeroSuivant(llc)}. Elles partent en anglais.
          </span>
        </p>
      </Section>
      <Section titre="Devis de la LLC">
        <Champ id="prefixe_devis" label="Début des numéros" taille="moyen" maxLength={20} defaultValue={v('prefixe_devis')} required />
        <Champ id="prochain_devis" label="Prochain numéro" taille="moyen" droite inputMode="numeric" defaultValue={v('prochain_devis')} />
      </Section>
      <Section titre="Bons de commande de la LLC">
        <Champ id="prefixe_bc" label="Début des numéros" taille="moyen" maxLength={20} defaultValue={v('prefixe_bc')} required />
        <Champ id="prochain_bc" label="Prochain numéro" taille="moyen" droite inputMode="numeric" defaultValue={v('prochain_bc')} />
      </Section>
      <Section titre="Avoirs de la LLC">
        <Champ id="prefixe_avoir" label="Début des numéros" taille="moyen" maxLength={20} defaultValue={v('prefixe_avoir')} required />
        <Champ id="prochain_avoir" label="Prochain numéro" taille="moyen" droite inputMode="numeric" defaultValue={v('prochain_avoir')} />
      </Section>
    </form>
  )
}

function FormulaireClient({ client }: { client?: ClientLlc }) {
  const [etat, action, enCours] = useActionState(client ? modifierClientLlc : creerClientLlc, {})
  const v = (cle: 'nom' | 'pays' | 'adresse' | 'email' | 'numero_fiscal' | 'devise' | 'paiement' | 'marge_pct' | 'frais_pct') => String(etat.valeurs?.[cle] ?? client?.[cle] ?? '')
  const pct = (cle: 'marge_pct' | 'frais_pct') => (etat.valeurs?.[cle] ?? (client ? String(client[cle]).replace('.', ',') : '0'))
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{client ? 'Modifier le client' : 'Nouveau client de la LLC'}</h1>
        <p className="sous">{client ? client.nom : 'Un client hors d’Algérie, payé en dollars ou en euros.'}</p>
      </div>
      <form action={action}>
        {client && <input type="hidden" name="id" value={client.id} />}
        <div className="rangee">
          <Champ id="nom" label="Nom" taille="plein" maxLength={160} defaultValue={v('nom')} required />
        </div>
        <div className="rangee">
          <Champ id="pays" label="Pays" list="pays-llc" maxLength={80} defaultValue={v('pays')} />
          <Champ id="adresse" label="Adresse" maxLength={240} defaultValue={v('adresse')} />
        </div>
        <div className="rangee">
          <Champ id="email" label="E-mail pour les factures" type="email" maxLength={160} placeholder="Où envoyer ses factures" defaultValue={v('email')} />
          <Champ id="numero_fiscal" label="Numéro fiscal ou de TVA" maxLength={60} placeholder="Facultatif" defaultValue={v('numero_fiscal')} />
        </div>
        <div className="rangee">
          <Segment nom="devise" label="Devise" options={DEVISES_LLC} valeur={v('devise') || 'USD'} />
          <Segment nom="paiement" label="Payé par" options={PAIEMENTS_LLC} valeur={v('paiement') || (client ? '' : 'stripe')} />
        </div>
        <div className="rangee">
          <Champ id="marge_pct" label="Marge (%)" droite inputMode="decimal" maxLength={8} defaultValue={pct('marge_pct')} />
          <Champ id="frais_pct" label="Frais de transaction (%)" droite inputMode="decimal" maxLength={8} defaultValue={pct('frais_pct')} />
        </div>
        <ListePays />
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Ses factures partent dans sa devise, en anglais. Les clients de la LLC ne se mélangent pas avec ceux de l’auto-entreprise.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={client ? `/llc/clients/${client.id}` : '/llc/clients'} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            {client ? 'Enregistrer' : 'Enregistrer le client'}
          </button>
        </div>
      </form>
    </>
  )
}

export function FormClientLlc({ client }: { client?: ClientLlc }) {
  return (
    <ANeuf>
      <FormulaireClient client={client} />
    </ANeuf>
  )
}
