'use client'

// Les fenêtres de la trésorerie de la LLC (partie 3, lot 3, maquette du 05/12/2026) : ajouter ou modifier un compte,
// le solde de la banque, un mouvement entre ses comptes, une dépense, « La LLC te verse », et le paiement d'une facture.
import Link from 'next/link'
import { useActionState, useState, type ReactNode } from 'react'
import type { ResultatScan } from '@/actions/scan'
import {
  ajouterCompteLlc,
  enregistrerDepenseLlc,
  enregistrerMouvementLlc,
  enregistrerPaiementLlc,
  enregistrerVerse,
  mettreAJourSoldeLlc,
  modifierCompteLlc,
} from '@/app/(app)/llc/tresorerie/actions'
import { dateFr } from '@/lib/calculs'
import { lireCentimes } from '@/lib/format'
import type { ChampsCheque } from '@/lib/lecture'
import { SCANNER } from '@/lib/modes'
import { montantLlc, type DeviseLlc } from '@/lib/llc'
import type { Projet } from '@/lib/projets'
import type { CompteLlc } from '@/lib/tresorerie-llc'
import { pourChamp } from '@/lib/tresorerie'
import { ANeuf } from './ANeuf'
import { ChoixProjet } from './FormsProjets'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'
import { ZoneScan, type Joint } from './ZoneScan'

const arrondi = (n: number) => Math.round(n * 100) / 100
const UNITE: Record<DeviseLlc, string> = { USD: '$', EUR: '€' }
const NOMS: Record<DeviseLlc, string> = { USD: 'en dollars', EUR: 'en euros' }

function Remarque({ children, icone = 'info' }: { children: ReactNode; icone?: 'info' | 'coche' | 'horloge' }) {
  return (
    <p className="remarque">
      <Icone nom={icone} taille={16} />
      <span>{children}</span>
    </p>
  )
}

function Titre({ titre, sous }: { titre: string; sous: string }) {
  return (
    <div className="pile" style={{ gap: 2 }}>
      <h1 id="titre">{titre}</h1>
      <p className="sous">{sous}</p>
    </div>
  )
}

function Actions({ retour, label, enCours, icone = 'coche' }: { retour: string; label: string; enCours: boolean; icone?: 'coche' | 'plus' }) {
  return (
    <div className="actions">
      <Link href={retour} className={classeBouton()}>
        Annuler
      </Link>
      <button type="submit" className={classeBouton('principal')} disabled={enCours}>
        <Icone nom={icone} />
        {label}
      </button>
    </div>
  )
}

function ChoixCompte({ id, label, comptes, valeur, surChoix }: { id: string; label: string; comptes: { id: string; nom: string }[]; valeur: string; surChoix: (v: string) => void }) {
  return (
    <div className="champ">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={id} className="choix" value={valeur} onChange={(e) => surChoix(e.target.value)}>
        {comptes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nom}
          </option>
        ))}
      </select>
    </div>
  )
}

function Encart({ titre, lignes }: { titre: string; lignes: [string, string][] }) {
  return (
    <div className="encart" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
      <span className="fort">{titre}</span>
      {lignes.map(([l, v]) => (
        <div key={l} className="cle-valeur">
          <span>{l}</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  )
}

// ---------- Ajouter un compte ----------

function FormulaireCompte() {
  const [etat, action, enCours] = useActionState(ajouterCompteLlc, {})
  const v = etat.valeurs
  const [genre, setGenre] = useState<'banque' | 'stripe' | 'especes'>(v?.genre === 'stripe' ? 'stripe' : v?.genre === 'especes' ? 'especes' : 'banque')
  const [devise, setDevise] = useState<DeviseLlc>(v?.devise === 'EUR' ? 'EUR' : 'USD')
  return (
    <>
      <Titre titre="Ajouter un compte de la LLC" sous="Un compte en banque à l’étranger ou Stripe, en dollars ou en euros." />
      <form action={action}>
        <Segment
          nom="genre"
          label="Compte"
          options={[
            ['banque', 'Banque'],
            ['stripe', 'Stripe'],
            ['especes', 'Espèces'],
          ]}
          valeur={genre}
          surChoix={(g) => setGenre(g === 'stripe' ? 'stripe' : g === 'especes' ? 'especes' : 'banque')}
        />
        <div className="rangee">
          <Champ id="nom" label="Nom du compte" placeholder={genre === 'stripe' ? 'Stripe' : genre === 'especes' ? 'Espèces' : 'Banque LLC, compte en euros…'} defaultValue={v?.nom ?? (genre === 'stripe' ? 'Stripe' : genre === 'especes' ? 'Espèces' : '')} key={genre} maxLength={80} required />
          {genre === 'banque' && <Champ id="banque" label="Banque" defaultValue={v?.banque} maxLength={80} />}
        </div>
        <Segment
          nom="devise"
          label="Devise"
          options={[
            ['USD', 'Dollar'],
            ['EUR', 'Euro'],
          ]}
          valeur={devise}
          surChoix={(d) => setDevise(d === 'EUR' ? 'EUR' : 'USD')}
        />
        <div className="rangee">
          <Champ id="travail" label="Argent de la LLC au départ" droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.travail ?? '0'} />
          <Champ id="solde" label={genre === 'stripe' ? 'Solde chez Stripe au départ' : genre === 'especes' ? 'Liquide compté au départ' : 'Solde de la banque au départ'} droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.solde ?? '0'} />
        </div>
        <Remarque>Stripe est un compte comme les autres : le paiement y entre en entier, ses frais en sortent, puis Stripe verse le reste sur la banque de la LLC.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/llc/tresorerie" label="Ajouter le compte" enCours={enCours} icone="plus" />
      </form>
    </>
  )
}
export function FormCompteLlc() {
  return (
    <ANeuf>
      <FormulaireCompte />
    </ANeuf>
  )
}

// ---------- Modifier un compte ----------

export function FormModifierCompteLlc({ compte }: { compte: CompteLlc }) {
  const [etat, action, enCours] = useActionState(modifierCompteLlc, {})
  const v = etat.valeurs
  const unite = UNITE[compte.devise]
  const stripe = compte.genre === 'stripe'
  return (
    <>
      <Titre titre="Modifier le compte" sous={`${compte.nom}, ${NOMS[compte.devise]}.`} />
      <form action={action}>
        <input type="hidden" name="id" value={compte.id} />
        <div className="rangee">
          <Champ id="nom" label="Nom du compte" defaultValue={v?.nom ?? compte.nom} maxLength={80} required />
          {!stripe && <Champ id="banque" label="Banque" defaultValue={v?.banque ?? compte.banque} maxLength={80} />}
        </div>
        <div className="rangee">
          <Champ id="travail" label="Argent de la LLC au départ" droite inputMode="decimal" unite={unite} defaultValue={v?.travail ?? pourChamp(compte.depart, compte.devise)} />
          <Champ id="solde" label={stripe ? 'Solde chez Stripe au départ' : 'Solde de la banque au départ'} droite inputMode="decimal" unite={unite} defaultValue={v?.solde ?? pourChamp(compte.solde_depart, compte.devise)} />
        </div>
        <Remarque>Les chiffres de départ sont ceux du {dateFr(compte.depart_le)}, le jour où le compte a été ajouté. Les mouvements notés depuis s’y ajoutent.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`/llc/tresorerie/${compte.id}`} label="Enregistrer" enCours={enCours} />
      </form>
    </>
  )
}

// ---------- Mettre à jour le solde de la banque (ou chez Stripe) ----------

export function FormSoldeLlc({ compte, estime, jour }: { compte: CompteLlc; estime: number; jour: string }) {
  const [etat, action, enCours] = useActionState(mettreAJourSoldeLlc, {})
  const v = etat.valeurs
  const stripe = compte.genre === 'stripe'
  return (
    <>
      <Titre titre={stripe ? 'Mettre à jour le solde chez Stripe' : 'Mettre à jour le solde de la banque'} sous={`${compte.nom}, ${NOMS[compte.devise]}.`} />
      <form action={action}>
        <input type="hidden" name="compte_id" value={compte.id} />
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
          <Champ id="montant" label={stripe ? 'Solde chez Stripe' : 'Solde de la banque'} droite inputMode="decimal" unite={UNITE[compte.devise]} defaultValue={v?.montant} placeholder={pourChamp(estime, compte.devise)} required />
        </div>
        <Remarque>Recopie ce que dit {stripe ? 'Stripe' : 'la banque'} ce jour-là. L’écart avec l’argent de la LLC, c’est ce que Rubis n’a pas encore noté.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`/llc/tresorerie/${compte.id}`} label="Enregistrer le solde" enCours={enCours} />
      </form>
    </>
  )
}

// ---------- Entre les comptes de la LLC ----------

type PropsMouvement = { comptes: CompteLlc[]; argent: Record<string, number>; jour: string }

function FormulaireMouvement({ comptes, argent, jour }: PropsMouvement) {
  const [etat, action, enCours] = useActionState(enregistrerMouvementLlc, {})
  const v = etat.valeurs
  const [de, setDe] = useState(v?.de ?? (comptes.find((c) => c.genre === 'stripe') ?? comptes[0])?.id ?? '')
  const deCompte = comptes.find((c) => c.id === de)
  const possibles = comptes.filter((c) => c.id !== de && c.devise === deCompte?.devise)
  const [vers, setVers] = useState(v?.vers ?? (possibles.find((c) => c.genre === 'banque') ?? possibles[0])?.id ?? '')
  const versCompte = possibles.find((c) => c.id === vers) ?? possibles[0]
  const [montant, setMontant] = useState(v?.montant ?? '')
  const devise = deCompte?.devise ?? 'USD'
  const m = lireCentimes(montant)
  const choisirDe = (id: string) => {
    setDe(id)
    const c = comptes.find((x) => x.id === id)
    const autres = comptes.filter((x) => x.id !== id && x.devise === c?.devise)
    if (!autres.some((x) => x.id === vers)) setVers((autres.find((x) => x.genre === 'banque') ?? autres[0])?.id ?? '')
  }
  const manque = !deCompte || !versCompte
  return (
    <>
      <Titre titre="Nouveau mouvement" sous="De l’argent qui passe d’un compte de la LLC à un autre, par exemple Stripe qui verse sur la banque." />
      <form action={action}>
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} value={montant} onChange={(e) => setMontant(e.target.value)} required />
        </div>
        {manque ? (
          <Message genre="erreur">Il faut deux comptes de la LLC dans la même devise.</Message>
        ) : (
          <div className="rangee">
            <ChoixCompte id="de" label="De" comptes={comptes} valeur={de} surChoix={choisirDe} />
            <ChoixCompte id="vers" label="Vers" comptes={possibles} valeur={versCompte.id} surChoix={setVers} />
          </div>
        )}
        <div className="rangee">
          <Champ id="note" label="Note (facultatif)" taille="plein" defaultValue={v?.note} maxLength={160} />
        </div>
        {m > 0 && deCompte && versCompte && (
          <Encart
            titre="Après ce mouvement"
            lignes={[
              [deCompte.nom, montantLlc(arrondi((argent[deCompte.id] ?? 0) - m), devise)],
              [versCompte.nom, montantLlc(arrondi((argent[versCompte.id] ?? 0) + m), devise)],
            ]}
          />
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/llc/tresorerie" label="Enregistrer le mouvement" enCours={enCours || manque} />
      </form>
    </>
  )
}
export function FormMouvementLlc(props: PropsMouvement) {
  return (
    <ANeuf>
      <FormulaireMouvement {...props} />
    </ANeuf>
  )
}

// ---------- Une dépense de la LLC ----------

type PropsDepense = { comptes: CompteLlc[]; argent: Record<string, number>; jour: string; projets: Projet[] }

function FormulaireDepense({ comptes, argent, jour, projets }: PropsDepense) {
  const [etat, action, enCours] = useActionState(enregistrerDepenseLlc, {})
  const v = etat.valeurs
  const [de, setDe] = useState(v?.de ?? (comptes.find((c) => c.genre === 'banque') ?? comptes[0])?.id ?? '')
  const deCompte = comptes.find((c) => c.id === de)
  const [montant, setMontant] = useState(v?.montant ?? '')
  const devise = deCompte?.devise ?? 'USD'
  const m = lireCentimes(montant)
  return (
    <>
      <Titre titre="Nouvelle dépense de la LLC" sous="De l’argent qui sort d’un compte de la LLC pour son travail." />
      <form action={action}>
        <div className="rangee">
          <Champ id="libelle" label="Ce que c’est" taille="plein" placeholder="Logiciel, prestataire, frais de la banque…" defaultValue={v?.libelle} maxLength={160} required />
        </div>
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} value={montant} onChange={(e) => setMontant(e.target.value)} required />
        </div>
        {comptes.length ? (
          <div className="rangee">
            <ChoixCompte id="de" label="Payé depuis" comptes={comptes} valeur={de} surChoix={setDe} />
          </div>
        ) : (
          <Message genre="erreur">Ajoute d’abord un compte de la LLC.</Message>
        )}
        {projets.length > 1 && (
          <div className="rangee">
            <ChoixProjet projets={projets} valeur={v?.projet_id} />
          </div>
        )}
        {m > 0 && deCompte && <Encart titre="Après cette dépense" lignes={[[deCompte.nom, montantLlc(arrondi((argent[deCompte.id] ?? 0) - m), devise)]]} />}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/llc/tresorerie" label="Enregistrer la dépense" enCours={enCours || !comptes.length} />
      </form>
    </>
  )
}
export function FormDepenseLlc(props: PropsDepense) {
  return (
    <ANeuf>
      <FormulaireDepense {...props} />
    </ANeuf>
  )
}

// ---------- « La LLC te verse » ----------

type TonCompte = { id: string; nom: string; devise: string }
type PropsVerse = { comptes: CompteLlc[]; argent: Record<string, number>; tesComptes: TonCompte[]; travailToi: Record<string, number>; jour: string }

function FormulaireVerse({ comptes, argent, tesComptes, travailToi, jour }: PropsVerse) {
  const [etat, action, enCours] = useActionState(enregistrerVerse, {})
  const v = etat.valeurs
  const [de, setDe] = useState(v?.de ?? (comptes.find((c) => c.genre === 'banque') ?? comptes[0])?.id ?? '')
  const deCompte = comptes.find((c) => c.id === de)
  const possibles = tesComptes.filter((c) => c.devise === deCompte?.devise)
  const [vers, setVers] = useState(v?.vers_toi ?? possibles[0]?.id ?? '')
  const versCompte = possibles.find((c) => c.id === vers) ?? possibles[0]
  const [montant, setMontant] = useState(v?.montant ?? '')
  const devise = deCompte?.devise ?? 'USD'
  const m = lireCentimes(montant)
  const choisirDe = (id: string) => {
    setDe(id)
    const c = comptes.find((x) => x.id === id)
    const autres = tesComptes.filter((x) => x.devise === c?.devise)
    if (!autres.some((x) => x.id === vers)) setVers(autres[0]?.id ?? '')
  }
  return (
    <>
      <Titre titre="La LLC te verse" sous="De l’argent de la LLC qui passe sur un de tes comptes." />
      <form action={action}>
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} value={montant} onChange={(e) => setMontant(e.target.value)} required />
        </div>
        {comptes.length ? (
          <div className="rangee">
            <ChoixCompte id="de" label="De (compte de la LLC)" comptes={comptes} valeur={de} surChoix={choisirDe} />
            {versCompte ? (
              <ChoixCompte id="vers_toi" label="Vers (ton compte)" comptes={possibles} valeur={versCompte.id} surChoix={setVers} />
            ) : (
              <div className="champ">
                <span className="etiquette">Vers (ton compte)</span>
                <Message genre="erreur">Tu n’as pas de compte {NOMS[devise]} dans ta trésorerie.</Message>
              </div>
            )}
          </div>
        ) : (
          <Message genre="erreur">Ajoute d’abord un compte de la LLC.</Message>
        )}
        <div className="rangee">
          <Champ id="note" label="Note (facultatif)" taille="plein" defaultValue={v?.note} maxLength={160} />
        </div>
        {m > 0 && deCompte && versCompte && (
          <Encart
            titre="Après ce versement"
            lignes={[
              [deCompte.nom, montantLlc(arrondi((argent[deCompte.id] ?? 0) - m), devise)],
              [`Ton ${versCompte.nom.charAt(0).toLowerCase()}${versCompte.nom.slice(1)}`, montantLlc(arrondi((travailToi[versCompte.id] ?? 0) + m), devise)],
            ]}
          />
        )}
        <Remarque>Il apparaît aussi dans ta trésorerie à toi : « Reçu de la LLC ». Il va vers un de tes comptes dans la même devise.</Remarque>
        <Remarque icone="coche">Il ne compte pas dans ton chiffre d’affaires d’auto-entrepreneur : c’est l’argent de ta LLC qui passe chez toi.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/llc/tresorerie" label="Enregistrer le versement" enCours={enCours || !deCompte || !versCompte} />
      </form>
    </>
  )
}
export function FormVerse(props: PropsVerse) {
  return (
    <ANeuf>
      <FormulaireVerse {...props} />
    </ANeuf>
  )
}

// ---------- Le paiement d'une facture de la LLC ----------

type PropsPaiement = {
  facture: { id: string; numero: string; client_nom: string; devise: DeviseLlc; paiement: 'stripe' | 'virement' | 'especes'; reste: number }
  comptes: CompteLlc[]
  jour: string
}

type ModeLlc = 'stripe' | 'virement' | 'cheque' | 'especes'
const lireMode = (x: string | undefined): ModeLlc | null => (x === 'stripe' || x === 'virement' || x === 'cheque' || x === 'especes' ? x : null)

export function FormPaiementLlc({ facture, comptes, jour }: PropsPaiement) {
  const [etat, action, enCours] = useActionState(enregistrerPaiementLlc, {})
  const v = etat.valeurs
  const dans = comptes.filter((c) => c.devise === facture.devise)
  // Un chèque, comme un virement, arrive sur un compte en banque.
  const defaut = (mode: ModeLlc) => (dans.find((c) => c.genre === (mode === 'virement' || mode === 'cheque' ? 'banque' : mode)) ?? dans[0])?.id ?? ''
  const [mode, setMode] = useState<ModeLlc>(lireMode(v?.mode) ?? facture.paiement)
  const [compte, setCompte] = useState(v?.compte_id ?? defaut(facture.paiement))
  const [montant, setMontant] = useState(v?.montant ?? pourChamp(facture.reste, facture.devise))
  const [frais, setFrais] = useState(v?.frais ?? '')
  // Le chèque (30/12/2026) : son numéro, sa banque et sa photo, avec le scan de l'auto-entreprise.
  const [numero, setNumero] = useState(v?.cheque_numero ?? '')
  const [banque, setBanque] = useState(v?.cheque_banque ?? '')
  const [justificatif, setJustificatif] = useState(v?.justificatif ?? '')
  const [joint, setJoint] = useState<Joint | null>(null)
  const m = lireCentimes(montant)
  const f = mode === 'stripe' ? lireCentimes(frais) : 0
  const choisi = dans.find((c) => c.id === compte)
  const choisirMode = (x: string) => {
    const nouveau = lireMode(x) ?? 'stripe'
    setMode(nouveau)
    setCompte(defaut(nouveau))
  }
  function surScan(resultat: ResultatScan, nouveau: Joint) {
    if (resultat.chemin) setJustificatif(resultat.chemin)
    setJoint(nouveau)
    const c = resultat.champs as ChampsCheque | undefined
    if (c?.numero) setNumero(c.numero)
    if (c?.banque) setBanque(c.banque)
  }
  const unite = UNITE[facture.devise]
  return (
    <>
      <Titre titre="Enregistrer un paiement" sous={`Facture ${facture.numero}, ${facture.client_nom}`} />
      <form action={action}>
        <input type="hidden" name="facture_id" value={facture.id} />
        <input type="hidden" name="justificatif" value={mode === 'cheque' ? justificatif : ''} />
        <div className="encart">
          <span className="fort">Reste à payer</span>
          <span className="montant">{montantLlc(facture.reste, facture.devise)}</span>
        </div>
        <Segment
          nom="mode"
          label="Payée par"
          options={[
            ['stripe', 'Stripe'],
            ['virement', 'Virement'],
            ['cheque', 'Chèque'],
            ['especes', 'Espèces'],
          ]}
          valeur={mode}
          surChoix={choisirMode}
        />
        {mode === 'cheque' && (
          <>
            <ZoneScan
              genre="cheque"
              document="Chèque"
              titre="Chèque scanné"
              texte={() => ''}
              bouton={SCANNER.cheque}
              remplacer="Remplacer l’image"
              facultatif
              joint={joint}
              ancien={justificatif}
              surResultat={surScan}
            />
            <div className="rangee">
              <Champ id="cheque_numero" label="Numéro du chèque" maxLength={40} value={numero} onChange={(e) => setNumero(e.target.value)} required />
              <Champ id="cheque_banque" label="Banque" maxLength={80} value={banque} onChange={(e) => setBanque(e.target.value)} required />
            </div>
          </>
        )}
        <div className="rangee">
          <Champ id="montant" label="Montant payé" droite inputMode="decimal" unite={unite} value={montant} onChange={(e) => setMontant(e.target.value)} required />
          <Champ id="date" label="Date du paiement" type="date" defaultValue={v?.date ?? jour} required />
        </div>
        {dans.length ? (
          <div className="rangee">
            {mode === 'stripe' && <Champ id="frais" label="Frais Stripe" droite inputMode="decimal" unite={unite} value={frais} onChange={(e) => setFrais(e.target.value)} placeholder="0" />}
            <ChoixCompte id="compte_id" label="Arrive sur" comptes={dans} valeur={choisi?.id ?? ''} surChoix={setCompte} />
          </div>
        ) : (
          <Message genre="erreur">Ajoute d’abord un compte de la LLC {NOMS[facture.devise]} dans sa trésorerie.</Message>
        )}
        {m > 0 && (
          <p className="sous" style={{ margin: 0 }}>
            {m >= facture.reste ? 'Après ce paiement, la facture sera payée en totalité.' : `Après ce paiement, il restera ${montantLlc(arrondi(facture.reste - m), facture.devise)} à payer.`}
          </p>
        )}
        {m > 0 && choisi && f > 0 && (
          <Encart
            titre={`Sur ${choisi.nom}`}
            lignes={[
              ['Le paiement entre', `+ ${montantLlc(m, facture.devise)}`],
              [mode === 'stripe' ? 'Les frais Stripe sortent' : 'Les frais sortent', `− ${montantLlc(f, facture.devise)}`],
              ['Reste', montantLlc(arrondi(m - f), facture.devise)],
            ]}
          />
        )}
        {mode !== 'cheque' && (
        <Remarque>
          {mode === 'stripe'
            ? 'Le paiement entre en entier sur Stripe, puis ses frais en sortent. Plus tard, avec Stripe relié, ce paiement se notera tout seul.'
            : mode === 'especes'
              ? 'En espèces, le paiement arrive sur le compte Espèces de la LLC que tu choisis, dans la devise de la facture.'
              : 'Par virement, le paiement arrive sur le compte de la LLC que tu choisis, dans la devise de la facture.'}
        </Remarque>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`/llc/factures/${facture.id}`} label="Enregistrer le paiement" enCours={enCours || !dans.length} />
      </form>
    </>
  )
}
