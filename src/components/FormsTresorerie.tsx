'use client'

// Les fenêtres de la trésorerie : ajouter un compte, un mouvement, un achat de devises, une sortie, le solde de la banque,
// et « Payé » sur un abonnement de « Mes frais ». Maquette validée le 05/12/2026.
import Link from 'next/link'
import { useActionState, useState, type ReactNode } from 'react'
import { abonnementPaye, ajouterCompte, ajouterFraisFacture, enregistrerAchat, enregistrerMouvement, enregistrerSortie, mettreAJourSolde, modifierCompte } from '@/app/(app)/tresorerie/actions'
import { dateFr } from '@/lib/calculs'
import { lireCentimes, lireMontant } from '@/lib/format'
import type { Projet } from '@/lib/projets'
import { CATEGORIES, type GroupeCategorie } from '@/lib/categories'
import { enDeviseCompte, NOMS_DEVISE, pourChamp, prochainApresPaiement, tauxLisible, UNITE, type Compte, type DeviseCompte } from '@/lib/tresorerie'
import { ANeuf } from './ANeuf'
import { ChoixProjet } from './FormsProjets'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

const lire = (v: string, d: DeviseCompte) => (d === 'DZD' ? lireMontant(v) : lireCentimes(v))
const arrondi = (n: number) => Math.round(n * 100) / 100

function Remarque({ children, icone = 'info' }: { children: ReactNode; icone?: 'info' | 'coche' }) {
  return (
    <p className="remarque">
      <Icone nom={icone} taille={16} />
      <span>{children}</span>
    </p>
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

// Liste des comptes, le choix fait d'abord.
function ChoixCompte({ id, label, comptes, valeur, surChoix, vide }: { id: string; label: string; comptes: Compte[]; valeur: string; surChoix: (v: string) => void; vide?: string }) {
  return (
    <div className="champ">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={id} className="choix" value={valeur} onChange={(e) => surChoix(e.target.value)}>
        {vide !== undefined && <option value="">{vide}</option>}
        {comptes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.principal ? `${c.nom} (principal)` : c.nom}
          </option>
        ))}
      </select>
    </div>
  )
}

// Catégorie d'une sortie (validées le 09/12/2026), par groupe.
function ChoixCategorie({ valeur, groupes }: { valeur?: string | null; groupes?: GroupeCategorie[] }) {
  const liste = CATEGORIES.filter((g) => !groupes || groupes.includes(g.groupe))
  return (
    <div className="champ plein">
      <label htmlFor="categorie">Catégorie</label>
      <select id="categorie" name="categorie" className="choix" defaultValue={valeur ?? ''}>
        <option value="">À classer</option>
        {liste.map((g) => (
          <optgroup key={g.groupe} label={g.titre}>
            {g.liste.map(([k, nom]) => (
              <option key={k} value={k}>
                {nom}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}

function Encart({ titre, lignes }: { titre?: string; lignes: [string, string][] }) {
  return (
    <div className="encart" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
      {titre && <span className="fort">{titre}</span>}
      {lignes.map(([l, v]) => (
        <div key={l} className="cle-valeur">
          <span>{l}</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  )
}

const principalOuPremier = (liste: Compte[]) => (liste.find((c) => c.principal) ?? liste[0])?.id ?? ''

// ---------- Ajouter un compte ----------

function FormulaireCompte() {
  const [etat, action, enCours] = useActionState(ajouterCompte, {})
  const v = etat.valeurs
  const [devise, setDevise] = useState<DeviseCompte>((v?.devise as DeviseCompte) ?? 'DZD')
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Ajouter un compte</h1>
        <p className="sous">Un compte en banque, en DA, en dollars ou en euros.</p>
      </div>
      <form action={action}>
        <div className="rangee">
          <Champ id="nom" label="Nom du compte" placeholder="Compte entreprise, compte perso…" defaultValue={v?.nom} maxLength={80} required />
          <Champ id="banque" label="Banque" defaultValue={v?.banque} maxLength={80} />
          <Champ id="numero" label="Numéro du compte (sur le relevé)" defaultValue={v?.numero} maxLength={20} inputMode="numeric" />
        </div>
        <Segment
          nom="devise"
          label="Devise"
          options={[
            ['DZD', 'DA'],
            ['USD', 'Dollar'],
            ['EUR', 'Euro'],
          ]}
          valeur={devise}
          surChoix={(d) => setDevise(d as DeviseCompte)}
        />
        <div className="rangee">
          <Champ id="travail" label="Argent du travail au départ" droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.travail ?? '0'} />
          <Champ id="solde" label="Solde de la banque au départ" droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.solde ?? '0'} />
        </div>
        <label className="case">
          <input type="checkbox" name="principal" defaultChecked={v?.principal === 'on'} disabled={devise !== 'DZD'} />
          <span className="deux-lignes">
            <span className="fort">Compte principal</span>
            <span className="petit">Proposé d’office pour les virements et les chèques de tes factures, en DA.</span>
          </span>
        </label>
        <Remarque>« Espèces en main » existe déjà : pas besoin de le créer.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/tresorerie" label="Ajouter le compte" enCours={enCours} icone="plus" />
      </form>
    </>
  )
}
export function FormCompte() {
  return (
    <ANeuf>
      <FormulaireCompte />
    </ANeuf>
  )
}

// ---------- Modifier un compte ----------

export function FormModifierCompte({ compte }: { compte: Compte }) {
  const [etat, action, enCours] = useActionState(modifierCompte, {})
  const v = etat.valeurs
  const banque = compte.genre === 'banque'
  const unite = UNITE[compte.devise]
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Modifier le compte</h1>
        <p className="sous">{banque ? `${compte.nom}, ${NOMS_DEVISE[compte.devise]}.` : 'Ton liquide, en DA.'}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={compte.id} />
        {banque && (
          <div className="rangee">
            <Champ id="nom" label="Nom du compte" defaultValue={v?.nom ?? compte.nom} maxLength={80} required />
            <Champ id="banque" label="Banque" defaultValue={v?.banque ?? compte.banque} maxLength={80} />
            <Champ id="numero" label="Numéro du compte (sur le relevé)" defaultValue={v?.numero ?? compte.numero} maxLength={20} inputMode="numeric" />
          </div>
        )}
        <div className="rangee">
          <Champ id="travail" label="Argent du travail au départ" droite inputMode="decimal" unite={unite} defaultValue={v?.travail ?? pourChamp(compte.depart, compte.devise)} />
          <Champ id="solde" label={banque ? 'Solde de la banque au départ' : 'Liquide au départ'} droite inputMode="decimal" unite={unite} defaultValue={v?.solde ?? pourChamp(compte.solde_depart, compte.devise)} />
        </div>
        {banque && compte.devise === 'DZD' && (
          <label className="case">
            <input type="checkbox" name="principal" defaultChecked={v ? v.principal === 'on' : compte.principal} />
            <span className="deux-lignes">
              <span className="fort">Compte principal</span>
              <span className="petit">Proposé d’office pour les virements et les chèques de tes factures, en DA.</span>
            </span>
          </label>
        )}
        <Remarque>Les chiffres de départ sont ceux du {dateFr(compte.depart_le)}, le jour où le compte a été ajouté. Les mouvements notés depuis s’y ajoutent.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`/tresorerie/${compte.id}`} label="Enregistrer" enCours={enCours} />
      </form>
    </>
  )
}

// ---------- Nouveau mouvement : versement, retrait, entre mes comptes ----------

type GenreMouvement = 'versement' | 'retrait' | 'virement'
type PropsMouvement = { comptes: Compte[]; travail: Record<string, number>; jour: string }

function FormulaireMouvement({ comptes, travail, jour }: PropsMouvement) {
  const [etat, action, enCours] = useActionState(enregistrerMouvement, {})
  const v = etat.valeurs
  const caisse = comptes.filter((c) => c.genre === 'especes')
  const banquesDa = comptes.filter((c) => c.genre === 'banque' && c.devise === 'DZD')
  const banques = comptes.filter((c) => c.genre === 'banque')
  const [genre, setGenre] = useState<GenreMouvement>((v?.genre as GenreMouvement) ?? 'versement')
  const listes = (g: GenreMouvement) => (g === 'versement' ? [caisse, banquesDa] : g === 'retrait' ? [banquesDa, caisse] : [banques, banques])
  const [listeDe, listeVers] = listes(genre)
  const [de, setDe] = useState(v?.de ?? principalOuPremier(listeDe))
  const deCompte = comptes.find((c) => c.id === de)
  const versPossibles = genre === 'virement' ? listeVers.filter((c) => c.id !== de && c.devise === deCompte?.devise) : listeVers
  const [vers, setVers] = useState(v?.vers ?? principalOuPremier(versPossibles))
  const versCompte = versPossibles.find((c) => c.id === vers) ?? versPossibles[0]
  const [montant, setMontant] = useState(v?.montant ?? '')
  const devise = deCompte?.devise ?? 'DZD'
  const m = lire(montant, devise)

  const choisirGenre = (g: string) => {
    const nouveau = g as GenreMouvement
    setGenre(nouveau)
    const [d, w] = listes(nouveau)
    const premier = principalOuPremier(d)
    setDe(premier)
    const premierCompte = comptes.find((c) => c.id === premier)
    setVers(principalOuPremier(nouveau === 'virement' ? w.filter((c) => c.id !== premier && c.devise === premierCompte?.devise) : w))
  }
  const choisirDe = (id: string) => {
    setDe(id)
    if (genre === 'virement' && (vers === id || comptes.find((c) => c.id === vers)?.devise !== comptes.find((c) => c.id === id)?.devise)) {
      const dev = comptes.find((c) => c.id === id)?.devise
      setVers(principalOuPremier(banques.filter((c) => c.id !== id && c.devise === dev)))
    }
  }
  const manque = !listeDe.length || !versPossibles.length
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Nouveau mouvement</h1>
        <p className="sous">De l’argent qui passe d’un de tes comptes à un autre.</p>
      </div>
      <form action={action}>
        <Segment
          nom="genre"
          label="Mouvement"
          options={[
            ['versement', 'Versement'],
            ['retrait', 'Retrait'],
            ['virement', 'Entre mes comptes'],
          ]}
          valeur={genre}
          surChoix={choisirGenre}
        />
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} value={montant} onChange={(e) => setMontant(e.target.value)} required />
        </div>
        {manque ? (
          <Message genre="erreur">{genre === 'virement' ? 'Il te faut deux comptes en banque de la même devise.' : 'Ajoute d’abord un compte en banque en DA.'}</Message>
        ) : (
          <div className="rangee">
            <ChoixCompte id="de" label="De" comptes={listeDe} valeur={de} surChoix={choisirDe} />
            <ChoixCompte id="vers" label="Vers" comptes={versPossibles} valeur={versCompte?.id ?? ''} surChoix={setVers} />
          </div>
        )}
        <div className="rangee">
          <Champ id="note" label="Note (facultatif)" taille="plein" defaultValue={v?.note} maxLength={160} />
        </div>
        {m > 0 && deCompte && versCompte && (
          <Encart
            titre={`Après ce ${genre === 'virement' ? 'virement' : genre}`}
            lignes={[
              [deCompte.nom, enDeviseCompte(arrondi((travail[deCompte.id] ?? 0) - m), devise)],
              [versCompte.nom, enDeviseCompte(arrondi((travail[versCompte.id] ?? 0) + m), devise)],
            ]}
          />
        )}
        <Remarque>Versement : ton liquide passe sur un compte. Retrait : l’inverse. Entre mes comptes : d’une banque à l’autre.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/tresorerie" label="Enregistrer le mouvement" enCours={enCours || manque} />
      </form>
    </>
  )
}
export function FormMouvement(props: PropsMouvement) {
  return (
    <ANeuf>
      <FormulaireMouvement {...props} />
    </ANeuf>
  )
}

// ---------- Acheter des devises ----------

type PropsAchat = { comptes: Compte[]; bcs: [string, string][]; jour: string }

function FormulaireAchat({ comptes, bcs, jour }: PropsAchat) {
  const [etat, action, enCours] = useActionState(enregistrerAchat, {})
  const v = etat.valeurs
  const enDa = comptes.filter((c) => c.devise === 'DZD')
  const devisesPossibles = (['USD', 'EUR'] as const).filter((d) => comptes.some((c) => c.devise === d))
  const [devise, setDevise] = useState<'USD' | 'EUR'>(((v?.devise as 'USD' | 'EUR') ?? devisesPossibles[0]) || 'USD')
  const enDevise = comptes.filter((c) => c.devise === devise)
  const [pris, setPris] = useState(v?.pris ?? (enDa.find((c) => c.genre === 'especes') ?? enDa[0])?.id ?? '')
  const [verse, setVerse] = useState(v?.verse ?? enDevise[0]?.id ?? '')
  const [donne, setDonne] = useState(v?.donne ?? '')
  const [recu, setRecu] = useState(v?.recu ?? '')
  const [bc, setBc] = useState(v?.bc ?? '')
  const da = lireMontant(donne)
  const r = lireCentimes(recu)
  const taux = da > 0 && r > 0 ? da / r : 0
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Acheter des devises</h1>
        <p className="sous">Les DA que tu donnes, les devises que tu reçois.</p>
      </div>
      <form action={action}>
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
        </div>
        <h2 style={{ fontSize: 15 }}>Tu donnes</h2>
        <div className="rangee">
          <Champ id="donne" label="Montant" droite inputMode="numeric" unite="DA" value={donne} onChange={(e) => setDonne(e.target.value)} required />
          <ChoixCompte id="pris" label="Pris sur" comptes={enDa} valeur={pris} surChoix={setPris} />
        </div>
        <h2 style={{ fontSize: 15 }}>Tu reçois</h2>
        {devisesPossibles.length === 0 ? (
          <Message genre="erreur">Ajoute d’abord un compte en dollars ou en euros.</Message>
        ) : (
          <div className="rangee">
            <Champ id="recu" label="Montant" droite inputMode="decimal" value={recu} onChange={(e) => setRecu(e.target.value)} required />
            <div className="champ">
              <label htmlFor="devise">Devise</label>
              <select
                id="devise"
                name="devise"
                className="choix"
                value={devise}
                onChange={(e) => {
                  const d = e.target.value as 'USD' | 'EUR'
                  setDevise(d)
                  setVerse(comptes.find((c) => c.devise === d)?.id ?? '')
                }}
              >
                {devisesPossibles.map((d) => (
                  <option key={d} value={d}>
                    {d === 'USD' ? 'Dollar' : 'Euro'}
                  </option>
                ))}
              </select>
            </div>
            <ChoixCompte id="verse" label="Versé sur" comptes={enDevise} valeur={verse} surChoix={setVerse} />
          </div>
        )}
        <div className="encart">
          <span className="fort">Taux</span>
          <span className="montant">{taux ? `${tauxLisible(taux)} DA pour 1 ${UNITE[devise]}` : '—'}</span>
        </div>
        <div className="rangee">
          <div className="champ plein">
            <label htmlFor="bc">Bon de commande (facultatif)</label>
            <select id="bc" name="bc" className="choix" value={bc} onChange={(e) => setBc(e.target.value)}>
              <option value="">Aucun, c’est pour moi</option>
              {bcs.map(([id, nom]) => (
                <option key={id} value={id}>
                  {nom}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Remarque>Le taux se calcule tout seul. Sans bon de commande, l’achat est pour toi.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/tresorerie" label="Enregistrer l’achat" enCours={enCours || devisesPossibles.length === 0} />
      </form>
    </>
  )
}
export function FormAchat(props: PropsAchat) {
  return (
    <ANeuf>
      <FormulaireAchat {...props} />
    </ANeuf>
  )
}

// ---------- Nouvelle sortie : dépense, pub, pour toi ----------

type GenreSortie = 'depense' | 'pub' | 'pour_moi'
// factures : les factures validées qu'une dépense peut viser, [id, « FAC 2026-007, client »] (frais d'une facture, 06/12/2026).
type PropsSortie = { comptes: Compte[]; bcs: [string, string][]; jour: string; projets: Projet[]; factures: [string, string][] }

function FormulaireSortie({ comptes, bcs, jour, projets, factures }: PropsSortie) {
  const [etat, action, enCours] = useActionState(enregistrerSortie, {})
  const v = etat.valeurs
  const [genre, setGenre] = useState<GenreSortie>((v?.genre as GenreSortie) ?? 'depense')
  const [compte, setCompte] = useState(v?.compte ?? principalOuPremier(comptes))
  const devise = comptes.find((c) => c.id === compte)?.devise ?? 'DZD'
  const choisirGenre = (g: string) => {
    setGenre(g as GenreSortie)
    // La pub se paie en devises : le premier compte en dollars ou en euros est proposé.
    if (g === 'pub') setCompte((comptes.find((c) => c.devise !== 'DZD') ?? comptes.find((c) => c.id === compte))?.id ?? compte)
  }
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Nouvelle sortie</h1>
        <p className="sous">De l’argent qui sort pour le travail.</p>
      </div>
      <form action={action}>
        <Segment
          nom="genre"
          label="Sortie"
          options={[
            ['depense', 'Dépense'],
            ['pub', 'Pub'],
            ['pour_moi', 'Pour toi'],
          ]}
          valeur={genre}
          surChoix={choisirGenre}
        />
        {genre === 'depense' && (
          <div className="rangee">
            <Champ id="libelle" label="Ce que c’est" taille="plein" placeholder="Matériel, prestataire, transport…" defaultValue={v?.libelle} maxLength={160} required />
          </div>
        )}
        {genre !== 'pub' && (
          <div className="rangee">
            <ChoixCategorie key={genre} valeur={v?.categorie ?? (genre === 'pour_moi' ? 'pris_pour_moi' : '')} groupes={genre === 'pour_moi' ? ['toi'] : undefined} />
          </div>
        )}
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.montant} required />
        </div>
        <div className="rangee">
          <ChoixCompte id="compte" label={genre === 'pour_moi' ? 'Compte' : 'Payé depuis'} comptes={comptes} valeur={compte} surChoix={setCompte} />
        </div>
        {genre !== 'pour_moi' && projets.length > 1 && (
          <div className="rangee">
            <ChoixProjet projets={projets} valeur={v?.projet_id} />
          </div>
        )}
        {genre === 'depense' && factures.length > 0 && (
          <div className="rangee">
            <div className="champ plein">
              <label htmlFor="facture_id">Facture (facultatif)</label>
              <select id="facture_id" name="facture_id" className="choix" defaultValue={v?.facture_id ?? ''}>
                <option value="">Aucune</option>
                {factures.map(([id, nom]) => (
                  <option key={id} value={id}>
                    {nom}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {genre === 'pub' && (
          <div className="rangee">
            <div className="champ plein">
              <label htmlFor="bc">Bon de commande (facultatif)</label>
              <select id="bc" name="bc" className="choix" defaultValue={v?.bc ?? ''}>
                <option value="">Aucun</option>
                {bcs.map(([id, nom]) => (
                  <option key={id} value={id}>
                    {nom}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <Remarque>
          {genre === 'depense'
            ? factures.length > 0
              ? 'La dépense sort de l’argent du travail du compte choisi. Avec une facture, elle compte aussi dans ce que cette facture te rapporte.'
              : 'La dépense sort de l’argent du travail du compte choisi.'
            : genre === 'pub'
              ? 'La pub se paie en dollars ou en euros, selon le compte.'
              : 'L’argent du travail baisse, le solde de la banque ne bouge pas : l’argent reste sur le compte et devient le tien.'}
        </Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/tresorerie" label="Enregistrer la sortie" enCours={enCours} />
      </form>
    </>
  )
}
export function FormSortie(props: PropsSortie) {
  return (
    <ANeuf>
      <FormulaireSortie {...props} />
    </ANeuf>
  )
}

// ---------- Frais d'une facture : « Ajouter un frais » (maquette validée le 06/12/2026) ----------

type PropsFraisFacture = {
  facture: { id: string; numero: string; client_nom: string }
  // Un frais lié au devis plutôt qu'à une facture (lot 5, 09/12/2026) : facture.id est alors l'id du devis.
  surDevis?: boolean
  comptes: Compte[]
  jour: string
  // Modifier un frais déjà saisi (demandé le 09/12/2026).
  frais?: { id: string; libelle: string; date: string; montant: number; compte: string; categorie: string | null }
}

function FormulaireFraisFacture({ facture, comptes, jour, frais, surDevis }: PropsFraisFacture) {
  const [etat, action, enCours] = useActionState(ajouterFraisFacture, {})
  const v = etat.valeurs
  const [compte, setCompte] = useState(v?.compte ?? frais?.compte ?? principalOuPremier(comptes))
  const devise = comptes.find((c) => c.id === compte)?.devise ?? 'DZD'
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{frais ? 'Modifier le frais' : 'Ajouter un frais'}</h1>
        <p className="sous">
          {surDevis ? 'Sur le devis' : 'Sur la facture'} {facture.numero}, {facture.client_nom}.
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name={surDevis ? 'devis_id' : 'facture_id'} value={facture.id} />
        {frais && <input type="hidden" name="depense_id" value={frais.id} />}
        <div className="rangee">
          <Champ id="libelle" label="Ce que c’est" taille="plein" placeholder="Matériel, prestataire, transport…" defaultValue={v?.libelle ?? frais?.libelle} maxLength={160} required />
        </div>
        <div className="rangee">
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? frais?.date ?? jour} required />
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.montant ?? (frais ? pourChamp(frais.montant, devise) : undefined)} required />
        </div>
        <div className="rangee">
          <ChoixCompte id="compte" label="Payé depuis" comptes={comptes} valeur={compte} surChoix={setCompte} />
        </div>
        <div className="rangee">
          <ChoixCategorie valeur={v?.categorie ?? frais?.categorie} groupes={['client', 'agence']} />
        </div>
        <Remarque>La dépense sort de l’argent du travail du compte choisi, comme une sortie de la trésorerie. Elle reste liée {surDevis ? 'à ce devis' : 'à cette facture'}.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={surDevis ? `/devis/${facture.id}` : `/factures/${facture.id}`} label={frais ? 'Enregistrer' : 'Ajouter le frais'} enCours={enCours} />
      </form>
    </>
  )
}
export function FormFraisFacture(props: PropsFraisFacture) {
  return (
    <ANeuf>
      <FormulaireFraisFacture {...props} />
    </ANeuf>
  )
}

// ---------- Solde de la banque ----------

type PropsSolde = { compte: Compte; travail: number; banque: number; jour: string }

function FormulaireSolde({ compte, travail, banque, jour }: PropsSolde) {
  const [etat, action, enCours] = useActionState(mettreAJourSolde, {})
  const v = etat.valeurs
  const liquide = compte.genre === 'especes'
  const [solde, setSolde] = useState(v?.solde ?? pourChamp(banque, compte.devise))
  const s = lire(solde, compte.devise)
  const m = (n: number) => enDeviseCompte(n, compte.devise)
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{liquide ? 'Liquide compté' : 'Solde de la banque'}</h1>
        <p className="sous">{[compte.nom, liquide ? '' : compte.banque].filter(Boolean).join(', ')}.</p>
      </div>
      <form action={action}>
        <input type="hidden" name="compte" value={compte.id} />
        <div className="rangee">
          <Champ
            id="solde"
            label={liquide ? 'Ce que tu as compté' : 'Solde que tu vois sur ta banque'}
            droite
            inputMode="decimal"
            unite={UNITE[compte.devise]}
            value={solde}
            onChange={(e) => setSolde(e.target.value)}
            required
          />
          <Champ id="date" label="Le" type="date" defaultValue={v?.date ?? jour} min={compte.depart_le} required />
        </div>
        <Encart
          lignes={[
            [liquide ? 'Liquide compté' : 'Solde de la banque', m(s)],
            ['Argent du travail', m(travail)],
            ['Ton argent à toi', m(arrondi(s - travail))],
          ]}
        />
        <Remarque>{liquide ? 'Compte ton liquide et note ce que tu as vraiment.' : 'Regarde ta banque, sur ton téléphone ou sur ton relevé, et recopie le solde.'}</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`/tresorerie/${compte.id}`} label="Enregistrer le solde" enCours={enCours} />
      </form>
    </>
  )
}
export function FormSolde(props: PropsSolde) {
  return (
    <ANeuf>
      <FormulaireSolde {...props} />
    </ANeuf>
  )
}

// ---------- « Mes frais » : abonnement payé ----------

type PropsPaye = {
  frais: { id: string; nom: string; rythme: 'mensuel' | 'annuel'; montant: number; devise: 'DZD' | 'USD'; prochain_paiement: string | null }
  comptes: Compte[]
  jour: string
  projets: Projet[]
}

function FormulairePaye({ frais, comptes, jour, projets }: PropsPaye) {
  const [etat, action, enCours] = useActionState(abonnementPaye, {})
  const v = etat.valeurs
  const dansSaDevise = comptes.filter((c) => c.devise === frais.devise)
  const [compte, setCompte] = useState(v?.compte ?? principalOuPremier(dansSaDevise.length ? dansSaDevise : comptes))
  const devise = comptes.find((c) => c.id === compte)?.devise ?? 'DZD'
  const [date, setDate] = useState(v?.date ?? jour)
  const prochain = prochainApresPaiement(frais.prochain_paiement, frais.rythme, date)
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Abonnement payé</h1>
        <p className="sous">
          {frais.nom}, {frais.rythme === 'annuel' ? 'annuel' : 'mensuel'}.
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="frais_id" value={frais.id} />
        <div className="rangee">
          <Champ id="date" label="Date du paiement" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.montant ?? (devise === frais.devise ? pourChamp(frais.montant, devise) : '')} required />
        </div>
        <div className="rangee">
          <ChoixCompte id="compte" label="Payé depuis" comptes={comptes} valeur={compte} surChoix={setCompte} />
        </div>
        {projets.length > 1 && (
          <div className="rangee">
            <ChoixProjet projets={projets} valeur={v?.projet_id} />
          </div>
        )}
        {prochain && <Encart lignes={[['Prochain paiement', dateFr(prochain)]]} />}
        <Remarque>La dépense sort de l’argent du travail du compte choisi, et la date du prochain paiement avance {frais.rythme === 'annuel' ? 'd’un an' : 'd’un mois'}.</Remarque>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour="/frais" label="Enregistrer le paiement" enCours={enCours} />
      </form>
    </>
  )
}
export function FormAbonnementPaye(props: PropsPaye) {
  return (
    <ANeuf>
      <FormulairePaye {...props} />
    </ANeuf>
  )
}
