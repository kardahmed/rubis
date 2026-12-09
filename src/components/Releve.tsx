'use client'

import Link from 'next/link'
import { useActionState, useMemo, useState } from 'react'
import { analyserReleve, enregistrerReleve, type Analyse, type Entree, type Sortie } from '@/app/(app)/factures/releve/actions'
import { dateFr } from '@/lib/calculs'
import { da } from '@/lib/format'
import { CATEGORIES, NOMS_CATEGORIES, type Categorie } from '@/lib/releve'
import { Pastille } from './pastilles'
import { Entete, Icone, Message, Tuiles, classeBouton } from './ui'

// Un montant dans la devise du relevé : centimes affichés seulement quand il y en a.
const SIGNES = { DZD: 'DA', USD: '$', EUR: '€' } as const
const enDeviseReleve = (m: number, devise: keyof typeof SIGNES = 'DZD') =>
  `${(Number.isInteger(m) ? String(m) : m.toFixed(2))
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')}\u00a0${SIGNES[devise]}`
const RECONNUES: Categorie[] = ['outils', 'publicite', 'banque']
const MODES = {
  cheque: 'Encaissement chèque',
  virement: 'Virement reçu',
  autre: 'Autre entrée',
} as const

type Periode = 'tout' | 'mois' | 'mois_dernier' | 'annee' | 'dates'
type Tranche = 'tous' | 'petit' | 'moyen' | 'grand'

function dansPeriode(date: string, periode: Periode, du: string, au: string, jour: string) {
  if (periode === 'tout') return true
  if (periode === 'mois') return date.slice(0, 7) === jour.slice(0, 7)
  if (periode === 'mois_dernier') {
    const d = new Date(`${jour.slice(0, 7)}-01T00:00:00Z`)
    d.setUTCMonth(d.getUTCMonth() - 1)
    return date.slice(0, 7) === d.toISOString().slice(0, 7)
  }
  if (periode === 'annee') return date.slice(0, 4) === jour.slice(0, 4)
  return (!du || date >= du) && (!au || date <= au)
}
const dansTranche = (m: number, t: Tranche) => t === 'tous' || (t === 'petit' ? m < 10_000 : t === 'moyen' ? m >= 10_000 && m <= 100_000 : m > 100_000)
const contient = (texte: string, mot: string) => !mot || texte.toLowerCase().includes(mot.trim().toLowerCase())

function Choix<T extends string>({ id, label, valeur, options, surChoix }: { id: string; label: string; valeur: T; options: [T, string][]; surChoix: (v: T) => void }) {
  return (
    <div className="champ" style={{ flex: '0 1 auto' }}>
      <label htmlFor={id}>{label}</label>
      <select id={id} className="choix" value={valeur} onChange={(e) => surChoix(e.target.value as T)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  )
}

export function Releve({ jour }: { jour: string }) {
  const [analyse, analyser, lecture] = useActionState<Analyse, FormData>(analyserReleve, {})
  if (!analyse.entrees || !analyse.sorties) return <Import analyser={analyser} lecture={lecture} erreur={analyse.erreur} />
  return <Rapprochement key={`${analyse.debut}-${analyse.fin}-${analyse.entrees.length}-${analyse.sorties.length}`} analyse={analyse} jour={jour} />
}

// Le compte reconnu par son numéro, et le solde lu sur le relevé.
function Compte({ analyse }: { analyse: Analyse }) {
  const devise = analyse.devise ?? 'DZD'
  if (!analyse.compte)
    return (
      <Message genre="erreur">
        {analyse.numero
          ? `Le compte n° ${analyse.numero} (${devise}) n’est pas encore dans Rubis : ajoute-le dans Trésorerie avec ce numéro, puis réimporte le relevé. La Sadaka et le solde attendent ce compte.`
          : 'Le numéro du compte n’a pas été lu sur ce relevé : la Sadaka et le solde ne peuvent pas être rangés.'}
      </Message>
    )
  return (
    <p className="remarque">
      <Icone nom="coche" taille={16} />
      <span>
        Compte reconnu : <strong>{analyse.compte.nom}</strong> ({devise}).
        {analyse.solde != null && ` Solde du relevé au ${dateFr(analyse.fin)} : ${enDeviseReleve(analyse.solde, devise)}, recopié dans la trésorerie à l’enregistrement.`} Les lignes déjà importées ne sont pas reprises.
      </span>
    </p>
  )
}

// Étape 1 : déposer le PDF.
function Import({ analyser, lecture, erreur }: { analyser: (f: FormData) => void; lecture: boolean; erreur?: string }) {
  const [nom, setNom] = useState('')
  return (
    <>
      <Entete
        retour={{ href: '/factures', label: 'Factures' }}
        titre="Importer un relevé bancaire"
        sous="Rubis lit les entrées d’argent et te propose les paiements à enregistrer, puis range tes frais."
      />
      <form action={analyser} className="pile carte" style={{ maxWidth: 640, gap: 18 }}>
        <label htmlFor="releve" className="depot">
          <span className="depot-icone">
            <Icone nom="televerser" taille={24} />
          </span>
          <span className="fort" style={{ fontSize: 17 }}>
            {nom || 'Dépose ton relevé ici'}
          </span>
          <span className="sous">{nom ? 'Prêt à être lu' : 'ou clique pour choisir le fichier PDF de ta banque'}</span>
          <input id="releve" name="releve" type="file" accept="application/pdf" required onChange={(e) => setNom(e.target.files?.[0]?.name ?? '')} />
        </label>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Entrées d’argent (chèques encaissés, virements reçus) et sorties (cartes, frais, retraits) sont proposées séparément.</span>
        </p>
        <p className="remarque">
          <Icone nom="cadenas" taille={16} />
          <span>Le relevé n’est pas gardé. Rien n’est enregistré sans ta validation.</span>
        </p>
        {erreur && <Message genre="erreur">{erreur}</Message>}
        <div className="actions" style={{ justifyContent: 'flex-end' }}>
          <Link href="/factures" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={lecture}>
            <Icone nom="scan" />
            {lecture ? 'Lecture…' : 'Lire le relevé'}
          </button>
        </div>
      </form>
    </>
  )
}

// Étape 2 : les entrées et les sorties, à cocher.
function Rapprochement({ analyse, jour }: { analyse: Analyse; jour: string }) {
  const [resultat, enregistrer, enCours] = useActionState(enregistrerReleve, {})
  const [onglet, setOnglet] = useState<'entrees' | 'sorties'>('entrees')
  const [entrees, setEntrees] = useState<(Entree & { coche: boolean })[]>(() =>
    analyse.entrees!.map((e) => ({
      ...e,
      coche: e.etat === 'trouve' || e.etat === 'encaisser',
    })),
  )
  const devise = analyse.devise ?? 'DZD'
  const enDA = devise === 'DZD'
  const montantSortie = (m: number) => enDeviseReleve(m, devise)
  // Un relevé en devises : ses sorties sont montrées, pas cochées (elles restent sur leur compte, hors Mes frais en DA).
  const [sorties, setSorties] = useState<(Sortie & { coche: boolean })[]>(() =>
    analyse.sorties!.map((s) => ({
      ...s,
      coche: enDA && !s.deja && (s.rejet !== null || RECONNUES.includes(s.categorie)),
    })),
  )
  const [sadakas, setSadakas] = useState(() => (analyse.sadakas ?? []).map((x) => ({ ...x, coche: !x.deja })))
  const sadakasCochees = sadakas.filter((x) => x.coche && !x.deja)
  const factures = analyse.factures ?? []

  // Filtres
  const [mot, setMot] = useState('')
  const [periode, setPeriode] = useState<Periode>('tout')
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [mode, setMode] = useState<'tous' | 'cheque' | 'virement' | 'autre'>('tous')
  const [etatE, setEtatE] = useState<'tous' | 'trouve' | 'choisir' | 'deja'>('tous')
  const [categorie, setCategorie] = useState<'toutes' | Categorie>('toutes')
  const [etatS, setEtatS] = useState<'tous' | 'reconnu' | 'a_classer' | 'deja'>('tous')
  const [tranche, setTranche] = useState<Tranche>('tous')

  const entreesVues = entrees.filter(
    (e) =>
      contient(`${e.libelle} ${e.cheque} ${e.client_nom ?? ''} ${e.facture_numero ?? ''}`, mot) &&
      dansPeriode(e.date, periode, du, au, jour) &&
      (mode === 'tous' || e.mode === mode) &&
      (etatE === 'tous' || e.etat === etatE) &&
      dansTranche(e.montant, tranche),
  )
  const etatSortie = (s: Sortie) => (s.deja ? 'deja' : s.categorie === 'a_classer' ? 'a_classer' : 'reconnu')
  const sortiesVues = sorties.filter(
    (s) =>
      contient(`${s.libelle} ${s.marchand}`, mot) &&
      dansPeriode(s.date, periode, du, au, jour) &&
      (categorie === 'toutes' || s.categorie === categorie) &&
      (etatS === 'tous' || etatSortie(s) === etatS) &&
      dansTranche(s.montant, tranche),
  )
  const parCategorie = useMemo(() => CATEGORIES.map((c) => [c, sorties.filter((s) => s.categorie === c).length] as const).filter(([, n]) => n), [sorties])

  const paiements = entrees.filter((e) => e.coche && (e.etat === 'trouve' || e.etat === 'choisir'))
  const encaissements = entrees.filter((e) => e.coche && e.etat === 'encaisser')
  const frais = sorties.filter((s) => s.coche && !s.deja && !s.rejet)
  const rejets = sorties.filter((s) => s.coche && !s.deja && s.rejet)
  const envoi = JSON.stringify({
    encaissements: encaissements.map((e) => ({
      paiement_id: e.paiement_id,
      date: e.date,
    })),
    rejets: rejets.map((s) => ({
      paiement_id: s.rejet!.paiement_id,
      date: s.date,
    })),
    paiements: paiements.map((e) => ({
      facture_id: e.facture_id,
      date: e.date,
      montant: e.montant,
      mode: e.mode,
      cheque: e.cheque,
    })),
    depenses: frais.map((s) => ({
      date: s.date,
      libelle: s.libelle,
      reference: s.reference,
      marchand: s.marchand,
      montant: s.montant,
      categorie: s.categorie,
    })),
    devise,
    compte_id: analyse.compte?.id ?? null,
    sadakas: analyse.compte ? sadakasCochees.map((x) => ({ date: x.date, libelle: x.libelle, montant: x.montant, ref: x.ref })) : [],
    solde: analyse.compte && analyse.solde != null && analyse.fin ? { date: analyse.fin, montant: analyse.solde } : null,
  })
  const sansFacture = paiements.some((e) => !e.facture_id)

  // Après l'enregistrement, ce qui vient d'être enregistré passe en « déjà ».
  const [vu, setVu] = useState<typeof resultat | null>(null)
  if (resultat !== vu && resultat.ok) {
    setVu(resultat)
    setEntrees((l) => l.map((e) => (e.coche && e.etat !== 'deja' ? { ...e, etat: 'deja', coche: false } : e)))
    setSorties((l) => l.map((s) => (s.coche && !s.deja ? { ...s, deja: true, coche: false } : s)))
    setSadakas((l) => l.map((x) => (x.coche && !x.deja ? { ...x, deja: true, coche: false } : x)))
  }

  const changerEntree = (cle: string, modif: Partial<Entree & { coche: boolean }>) => setEntrees((l) => l.map((e) => (e.cle === cle ? { ...e, ...modif } : e)))
  const changerSortie = (cle: string, modif: Partial<Sortie & { coche: boolean }>) => setSorties((l) => l.map((s) => (s.cle === cle ? { ...s, ...modif } : s)))

  const s_ = (n: number) => (n > 1 ? 's' : '')
  const morceaux = [
    paiements.length ? `${paiements.length} paiement${s_(paiements.length)}` : '',
    encaissements.length ? `${encaissements.length} chèque${s_(encaissements.length)} encaissé${s_(encaissements.length)}` : '',
    rejets.length ? `${rejets.length} chèque${s_(rejets.length)} rejeté${s_(rejets.length)}` : '',
    frais.length ? `${frais.length} frais` : '',
    analyse.compte && sadakasCochees.length ? 'la Sadaka' : '',
  ].filter(Boolean)
  const libelleBouton = morceaux.length
    ? `Enregistrer ${morceaux.length > 1 ? `${morceaux.slice(0, -1).join(', ')} et ${morceaux[morceaux.length - 1]}` : morceaux[0]}`
    : 'Rien à enregistrer'
  const total = (l: { montant: number }[]) => l.reduce((a, x) => a + x.montant, 0)

  return (
    <form action={enregistrer} className="pile" style={{ gap: 22 }}>
      <input type="hidden" name="envoi" value={envoi} />
      <Entete
        retour={{ href: '/factures', label: 'Factures' }}
        titre="Relevé bancaire"
        sous={`${analyse.compte ? analyse.compte.nom : 'Relevé de compte'}${analyse.numero ? ` (n° ${analyse.numero})` : ''}, du ${dateFr(analyse.debut)} au ${dateFr(analyse.fin)}`}
        actions={
          <>
            {/* Rechargement complet : on repart d'un écran d'import vide. */}
            <button type="button" className={classeBouton()} onClick={() => window.location.assign('/factures/releve')}>
              <Icone nom="televerser" />
              Importer un autre relevé
            </button>
            <button type="submit" className={classeBouton('principal')} disabled={enCours || !morceaux.length || sansFacture}>
              <Icone nom="coche" />
              {libelleBouton}
            </button>
          </>
        }
      />
      {resultat.erreur && <Message genre="erreur">{resultat.erreur}</Message>}
      {resultat.ok && <Message genre="ok">{resultat.ok}</Message>}
      <Compte analyse={analyse} />
      {sadakas.length > 0 && (
        <section className="pile carte" style={{ gap: 12 }}>
          <h2>Sadaka</h2>
          <p className="sous">La rémunération versée par la banque sort du compte en Sadaka, sur son montant brut.</p>
          <div className="tableau bloc">
            <table>
              <tbody>
                {sadakas.map((x) => (
                  <tr key={x.cle}>
                    <td style={{ width: 44 }}>
                      {!x.deja && analyse.compte && (
                        <input
                          type="checkbox"
                          className="coche"
                          aria-label={`Sadaka du ${dateFr(x.date)}`}
                          checked={x.coche}
                          onChange={(e) => setSadakas((l) => l.map((y) => (y.cle === x.cle ? { ...y, coche: e.target.checked } : y)))}
                        />
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(x.date)}</td>
                    <td>{x.libelle}</td>
                    <td className="num fort">{montantSortie(x.montant)}</td>
                    <td>
                      {x.deja ? (
                        <Pastille genre="discret" icone="coche">
                          Déjà en Sadaka
                        </Pastille>
                      ) : (
                        <Pastille genre="ok" icone="coche">
                          À sortir en Sadaka
                        </Pastille>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fort">Total : {montantSortie(Math.round(sadakas.reduce((a, x) => a + x.montant, 0) * 100) / 100)}</p>
        </section>
      )}
      {sansFacture && <Message genre="erreur">Un paiement coché n’a pas encore de facture : choisis-la, ou décoche la ligne.</Message>}

      <nav className="onglets controle" aria-label="Relevé" style={{ alignSelf: 'flex-start' }}>
        {(
          [
            ['entrees', 'Entrées', entrees.length],
            ['sorties', 'Sorties', sorties.length],
          ] as const
        ).map(([cle, label, n]) => (
          <a
            key={cle}
            href={`#${cle}`}
            aria-current={onglet === cle ? 'true' : undefined}
            onClick={(e) => {
              e.preventDefault()
              setOnglet(cle)
            }}
          >
            {label}
            <span>{n}</span>
          </a>
        ))}
      </nav>

      <div className="rangee" role="search" aria-label="Filtrer le relevé" style={{ alignItems: 'flex-end', gap: 12 }}>
        <div className="champ" style={{ flex: '1 1 240px' }}>
          <label htmlFor="mot">Rechercher</label>
          <div className="recherche controle" style={{ maxWidth: 'none', flex: 'none' }}>
            <Icone nom="recherche" />
            <input
              id="mot"
              type="search"
              value={mot}
              placeholder={onglet === 'entrees' ? 'Libellé, n° de chèque, client…' : 'Libellé, commerçant…'}
              onChange={(e) => setMot(e.target.value)}
            />
          </div>
        </div>
        <Choix
          id="periode"
          label="Période"
          valeur={periode}
          surChoix={setPeriode}
          options={[
            ['tout', 'Tout le relevé'],
            ['mois', 'Ce mois-ci'],
            ['mois_dernier', 'Mois dernier'],
            ['annee', 'Cette année'],
            ['dates', 'Dates choisies…'],
          ]}
        />
        {periode === 'dates' && (
          <>
            <div className="champ" style={{ flex: '0 1 170px' }}>
              <label htmlFor="du">Du</label>
              <input id="du" type="date" className="saisie" value={du} onChange={(e) => setDu(e.target.value)} />
            </div>
            <div className="champ" style={{ flex: '0 1 170px' }}>
              <label htmlFor="au">Au</label>
              <input id="au" type="date" className="saisie" value={au} onChange={(e) => setAu(e.target.value)} />
            </div>
          </>
        )}
        {onglet === 'entrees' ? (
          <>
            <Choix
              id="mode"
              label="Mode"
              valeur={mode}
              surChoix={setMode}
              options={[
                ['tous', 'Tous'],
                ['cheque', 'Chèques'],
                ['virement', 'Virements'],
                ['autre', 'Autres'],
              ]}
            />
            <Choix
              id="etat-e"
              label="État"
              valeur={etatE}
              surChoix={setEtatE}
              options={[
                ['tous', 'Tous'],
                ['trouve', 'Trouvés'],
                ['choisir', 'À choisir'],
                ['deja', 'Déjà enregistrés'],
              ]}
            />
          </>
        ) : (
          <>
            <Choix
              id="categorie"
              label="Catégorie"
              valeur={categorie}
              surChoix={setCategorie}
              options={[['toutes', 'Toutes'], ...CATEGORIES.map((c) => [c, NOMS_CATEGORIES[c]] as [Categorie, string])]}
            />
            <Choix
              id="etat-s"
              label="État"
              valeur={etatS}
              surChoix={setEtatS}
              options={[
                ['tous', 'Tous'],
                ['reconnu', 'Reconnus'],
                ['a_classer', 'À classer'],
                ['deja', 'Déjà dans Mes frais'],
              ]}
            />
          </>
        )}
        <Choix
          id="tranche"
          label="Montant"
          valeur={tranche}
          surChoix={setTranche}
          options={[
            ['tous', 'Tous'],
            ['petit', 'Moins de 10 000 DA'],
            ['moyen', '10 000 à 100 000 DA'],
            ['grand', 'Plus de 100 000 DA'],
          ]}
        />
      </div>

      {onglet === 'entrees' ? (
        <>
          <Tuiles
            chiffres={[
              {
                label: 'Entrées d’argent lues',
                valeur: String(entrees.length),
                note: 'chèques, virements, autres',
              },
              {
                label: 'Déjà enregistrées',
                valeur: String(entrees.filter((e) => e.etat === 'deja').length),
                note: 'rien à faire',
              },
              {
                label: 'À enregistrer',
                valeur: da(total(paiements)),
                note: `${entrees.filter((e) => e.etat === 'trouve').length} trouvé${entrees.filter((e) => e.etat === 'trouve').length > 1 ? 's' : ''}, ${entrees.filter((e) => e.etat === 'choisir').length} à choisir`,
              },
            ]}
          />
          <section className="pile">
            <h2>Entrées d’argent</h2>
            {entreesVues.length === 0 ? (
              <p className="sous">Aucune entrée ne correspond aux filtres.</p>
            ) : (
              <div className="tableau bloc">
                <table style={{ minWidth: 980 }}>
                  <thead>
                    <tr>
                      <th scope="col" aria-label="À enregistrer" style={{ width: 44 }} />
                      <th scope="col">Date</th>
                      <th scope="col">Sur le relevé</th>
                      <th scope="col" className="num">
                        Montant
                      </th>
                      <th scope="col">Facture</th>
                      <th scope="col">Rubis a trouvé</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entreesVues.map((e) => (
                      <tr key={e.cle}>
                        <td>
                          {e.etat !== 'deja' && (
                            <input
                              type="checkbox"
                              className="coche"
                              aria-label={`Enregistrer ${MODES[e.mode].toLowerCase()} du ${dateFr(e.date)}`}
                              checked={e.coche}
                              onChange={(x) =>
                                changerEntree(e.cle, {
                                  coche: x.target.checked,
                                })
                              }
                            />
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{dateFr(e.date)}</td>
                        <td>
                          <div className="deux-lignes">
                            <span className="fort">{MODES[e.mode]}</span>
                            <span className="petit">{e.cheque ? `N° ${e.cheque}` : e.libelle}</span>
                          </div>
                        </td>
                        <td className={e.etat === 'deja' ? 'num' : 'num fort'}>{da(e.montant)}</td>
                        <td>
                          {e.etat === 'choisir' ? (
                            <select
                              className="choix"
                              aria-label="Facture à payer"
                              style={{ height: 40, minWidth: 260 }}
                              value={e.facture_id ?? ''}
                              onChange={(x) =>
                                changerEntree(e.cle, {
                                  facture_id: x.target.value || null,
                                  coche: Boolean(x.target.value),
                                })
                              }
                            >
                              <option value="">Choisir une facture</option>
                              {factures
                                .filter((f) => f.reste >= e.montant)
                                .map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.numero}, {f.client_nom}, reste {da(f.reste)}
                                  </option>
                                ))}
                            </select>
                          ) : e.facture_id ? (
                            <div className="deux-lignes">
                              <Link href={`/factures/${e.facture_id}`} className="numero">
                                {e.facture_numero}
                              </Link>
                              {e.client_nom && <span className="petit">{e.client_nom}</span>}
                            </div>
                          ) : (
                            <span className="sous">—</span>
                          )}
                        </td>
                        <td>
                          {e.etat === 'deja' ? (
                            <Pastille genre="discret" icone="coche">
                              Déjà enregistré
                            </Pastille>
                          ) : e.etat === 'encaisser' ? (
                            <Pastille genre="ok" icone="coche">
                              Chèque déposé, à passer en encaissé
                            </Pastille>
                          ) : e.etat === 'trouve' ? (
                            <Pastille genre="ok" icone="coche">
                              Montant et client
                            </Pastille>
                          ) : (
                            <Pastille genre="attention" icone="demi">
                              À choisir
                            </Pastille>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="remarque">
              <Icone nom="info" taille={16} />
              <span>La date du paiement est celle de l’encaissement sur le relevé, et le numéro du chèque est repris. Les dépenses sont dans l’onglet Sorties.</span>
            </p>
          </section>
        </>
      ) : (
        <>
          <Tuiles
            chiffres={[
              {
                label: 'Sorties lues',
                valeur: String(sorties.length),
                note: 'cartes, frais, retraits',
              },
              {
                label: 'Reconnues',
                valeur: String(sorties.filter((s) => s.categorie !== 'a_classer').length),
                note: 'rangées dans une catégorie',
              },
              {
                label: 'À classer',
                valeur: String(sorties.filter((s) => s.categorie === 'a_classer').length),
                note: 'à ranger par toi',
              },
            ]}
          />
          <div className="ligne" style={{ gap: 8 }}>
            {parCategorie.map(([c, n]) => (
              <button
                key={c}
                type="button"
                className={categorie === c ? 'filtre-pastille actif' : 'filtre-pastille'}
                aria-pressed={categorie === c}
                onClick={() => setCategorie(categorie === c ? 'toutes' : c)}
              >
                {NOMS_CATEGORIES[c]}
                <span>{n}</span>
              </button>
            ))}
          </div>
          <section className="pile">
            <h2>Sorties d’argent</h2>
            {sortiesVues.length === 0 ? (
              <p className="sous">Aucune sortie ne correspond aux filtres.</p>
            ) : (
              <div className="tableau bloc">
                <table style={{ minWidth: 980 }}>
                  <thead>
                    <tr>
                      <th scope="col" aria-label="Ajouter à Mes frais" style={{ width: 44 }} />
                      <th scope="col">Date</th>
                      <th scope="col">Sur le relevé</th>
                      <th scope="col" className="num">
                        Montant
                      </th>
                      <th scope="col">Catégorie</th>
                      <th scope="col">Rubis a trouvé</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortiesVues.map((s) => (
                      <tr key={s.cle}>
                        <td>
                          {!s.deja && (
                            <input
                              type="checkbox"
                              className="coche"
                              aria-label={`Ajouter à Mes frais : ${s.libelle}`}
                              checked={s.coche}
                              onChange={(x) =>
                                changerSortie(s.cle, {
                                  coche: x.target.checked,
                                })
                              }
                            />
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{dateFr(s.date)}</td>
                        <td>
                          <div className="deux-lignes">
                            <span className="fort">{s.libelle}</span>
                            {s.marchand && <span className="petit">{s.marchand}</span>}
                          </div>
                        </td>
                        <td className="num fort">{montantSortie(s.montant)}</td>
                        <td>
                          {s.rejet ? (
                            <span className="sous">Pas un frais</span>
                          ) : (
                            <select
                              className="choix"
                              aria-label="Catégorie"
                              style={{ height: 40, minWidth: 200 }}
                              value={s.categorie}
                              disabled={s.deja}
                              onChange={(x) =>
                                changerSortie(s.cle, {
                                  categorie: x.target.value as Categorie,
                                })
                              }
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {NOMS_CATEGORIES[c]}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td>
                          {s.rejet ? (
                            <div className="deux-lignes">
                              <Pastille genre="alerte" icone="croix">
                                Chèque rejeté
                              </Pastille>
                              <Link href={`/factures/${s.rejet.facture_id}`} className="petit">
                                {s.rejet.facture_numero}
                              </Link>
                            </div>
                          ) : s.deja ? (
                            <Pastille genre="discret" icone="coche">
                              Déjà dans Mes frais
                            </Pastille>
                          ) : s.categorie === 'a_classer' ? (
                            <Pastille genre="attention" icone="demi">
                              À classer
                            </Pastille>
                          ) : (
                            <Pastille genre="ok" icone="coche">
                              Reconnu
                            </Pastille>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="remarque">
              <Icone nom="info" taille={16} />
              <span>Les frais cochés vont dans Mes frais, avec leur date et leur catégorie. Les retraits et dépenses personnelles ne comptent pas comme frais de l’activité.</span>
            </p>
            <p className="remarque">
              <Icone nom="info" taille={16} />
              <span>La publicité est seulement repérée et totalisée ici. Son lien avec chaque client et chaque campagne fait partie du bloc calculs, traité à part.</span>
            </p>
          </section>
        </>
      )}
    </form>
  )
}
