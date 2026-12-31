// L'onglet « Planning » de la fiche d'un groupe (maquettes validées le 31/12/2026) : tout ce qui se passe sur les projets de
// ses sociétés, en trois vues. « À faire » : ce qui reste, en retard d'abord, sans date à la fin. « Calendrier » : le mois.
// « Projets » : une carte par projet, avec ce qui reste, sa prochaine échéance et son document.
// Il se remplit tout seul (lib/planning.ts). Les quatre chiffres du haut filtrent la liste ; un clic ouvre l'élément en fenêtre.
import Link from 'next/link'
import type { ProjetPlanning } from '@/lib/donnees-missions'
import { avancementProjet, jourMois, nomMois } from '@/lib/missions'
import { GENRES_ELEMENT, TYPES_ELEMENT, aDebloquer, elementsDuProjet, grouperAFaire, type ElementPlanning, type GenreElement } from '@/lib/planning'
import { dateFr } from '@/lib/calculs'
import { FiltresPlanning } from './FiltresPlanning'
import { ChoixAnnee } from './FormsMissions'
import { Chemin, DateTache, JaugeProjet, PastilleStatut, moisVoisin } from './Projets'
import { Pastille } from './pastilles'
import { Icone, LienBouton, Tuiles, type Chiffre } from './ui'

type Params = Record<string, string | string[] | undefined>
type Vue = 'afaire' | 'calendrier' | 'projets'
type Filtre = Partial<Record<'vue' | 'societe' | 'projet' | 'type' | 'etat' | 'mois' | 'annee', string>>
const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const CLES: (keyof Filtre)[] = ['vue', 'societe', 'projet', 'type', 'etat', 'mois', 'annee']

export function PlanningGroupe({ groupeId, societes, projets, sp, jour }: { groupeId: string; societes: { id: string; nom: string }[]; projets: ProjetPlanning[]; sp: Params; jour: string }) {
  // L'adresse de l'onglet, avec ses filtres toujours dans le même ordre : une fenêtre ouverte d'ici y revient telle quelle.
  const adresse = (f: Filtre) => `/clients/groupe/${groupeId}?onglet=planning${CLES.map((k) => (f[k] ? `&${k}=${f[k]}` : '')).join('')}`
  const vue: Vue = un(sp.vue) === 'calendrier' ? 'calendrier' : un(sp.vue) === 'projets' ? 'projets' : 'afaire'
  const enCours = projets.filter((p) => p.statut === 'en_cours')
  const societe = societes.some((s) => s.id === un(sp.societe)) ? un(sp.societe) : ''
  const projet = vue !== 'projets' && enCours.some((p) => p.id === un(sp.projet) && (!societe || p.client_id === societe)) ? un(sp.projet) : ''
  const type = vue !== 'projets' && GENRES_ELEMENT.some((g) => g === un(sp.type)) ? (un(sp.type) as GenreElement) : ''
  const etat = vue === 'afaire' && (un(sp.etat) === 'retard' || un(sp.etat) === 'attente') ? un(sp.etat) : ''
  const moisCourant = jour.slice(0, 7)
  const mois = vue === 'calendrier' && /^\d{4}-(0[1-9]|1[0-2])$/.test(un(sp.mois)) ? un(sp.mois) : moisCourant
  const courante = jour.slice(0, 4)
  const annees = Array.from(new Set([courante, ...projets.map((p) => p.debut.slice(0, 4))])).sort((a, b) => b.localeCompare(a))
  const annee = vue === 'projets' && annees.includes(un(sp.annee)) ? un(sp.annee) : courante

  // Où l'on est : la vue et ses filtres. C'est là que reviennent les fenêtres.
  const ici: Filtre = { vue: vue === 'afaire' ? '' : vue, societe, projet, type, etat, mois: vue === 'calendrier' && mois !== moisCourant ? mois : '', annee: vue === 'projets' && annee !== courante ? annee : '' }
  const retour = adresse(ici)

  // Tout ce qui se suit sur les projets en cours ; les chiffres du haut comptent tout le groupe, sans les filtres.
  const tous = enCours.flatMap((p) => elementsDuProjet(p, jour, retour))
  const reste = tous.filter((e) => !e.fait)
  const retards = reste.filter((e) => e.retard)
  const attentes = reste.filter((e) => e.attente)
  const sansDate = reste.filter((e) => !e.date).length
  const dates = (liste: ElementPlanning[]) => liste.flatMap((e) => (e.date ? [e.date] : [])).sort()
  const societesEnCours = Array.from(new Set(enCours.map((p) => p.societe)))
  const chiffres: Chiffre[] = [
    {
      valeur: String(enCours.length),
      label: 'Projets en cours',
      note: societesEnCours.length > 1 ? `dans ${societesEnCours.length} sociétés` : societesEnCours[0],
      href: projets.length ? adresse({ vue: 'projets' }) : undefined,
    },
    {
      valeur: String(reste.length),
      label: 'À faire',
      note: reste.length && sansDate === reste.length ? (reste.length > 1 ? 'tous sans date' : 'sans date') : sansDate ? `dont ${sansDate} sans date` : undefined,
      href: reste.length ? adresse({}) : undefined,
      actif: vue === 'afaire' && !etat,
    },
    {
      valeur: String(retards.length),
      label: 'En retard',
      note: retards.length ? `depuis le ${jourMois(dates(retards)[0])}` : undefined,
      ton: retards.length ? 'alerte' : undefined,
      href: retards.length ? adresse({ etat: 'retard' }) : undefined,
      actif: etat === 'retard',
    },
    {
      valeur: String(attentes.length),
      label: 'En attente du client',
      note: dates(attentes).length ? `pour le ${jourMois(dates(attentes)[0])}` : undefined,
      href: attentes.length ? adresse({ etat: 'attente' }) : undefined,
      actif: etat === 'attente',
    },
  ]

  const filtres = tous.filter((e) => (!societe || e.client_id === societe) && (!projet || e.mission_id === projet) && (!type || e.genre === type))
  const deLaSociete = (liste: ProjetPlanning[]) => liste.filter((p) => !societe || p.client_id === societe)

  return (
    <>
      <Tuiles chiffres={chiffres} />
      <div className="pj-barre">
        <nav className="segment controle pj-segment" aria-label="Vue du planning" style={{ width: 340 }}>
          <Link href={adresse({ societe, projet, type })} aria-current={vue === 'afaire' ? 'true' : undefined} scroll={false}>
            À faire
          </Link>
          <Link href={adresse({ vue: 'calendrier', societe, projet, type })} aria-current={vue === 'calendrier' ? 'true' : undefined} scroll={false}>
            Calendrier
          </Link>
          <Link href={adresse({ vue: 'projets', societe })} aria-current={vue === 'projets' ? 'true' : undefined} scroll={false}>
            Projets
          </Link>
        </nav>
        <div className="pj-filtres">
          <FiltresPlanning
            base={adresse({ vue: ici.vue, etat: ici.etat, mois: ici.mois, annee: ici.annee })}
            societes={societes.map((s) => [s.id, s.nom])}
            projets={vue === 'projets' ? [] : enCours.map((p) => [p.id, p.nom, p.client_id])}
            types={vue === 'projets' ? [] : GENRES_ELEMENT.map((g) => [g, TYPES_ELEMENT[g].pluriel])}
            societe={societe}
            projet={projet}
            type={type}
          />
          {vue === 'projets' && annees.length > 1 && <ChoixAnnee annees={annees} valeur={annee} lien={`${adresse({ vue: 'projets', societe })}&annee=`} />}
          {vue === 'projets' && (
            <LienBouton href={`/groupes/${groupeId}/projet${societe ? `?societe=${societe}` : ''}`} genre="principal" icone="plus">
              Nouveau projet
            </LienBouton>
          )}
        </div>
      </div>
      {vue === 'afaire' && <AFaire elements={etat === 'retard' ? filtres.filter((e) => e.retard) : etat === 'attente' ? filtres.filter((e) => e.attente) : filtres} jour={jour} etat={etat} />}
      {vue === 'calendrier' && (
        <Calendrier
          elements={filtres}
          jour={jour}
          mois={mois}
          lienMois={(m) => adresse({ vue: 'calendrier', societe, projet, type, mois: m === moisCourant ? '' : m })}
          lienSansDate={adresse({ societe, projet, type })}
        />
      )}
      {vue === 'projets' && (
        <Projets
          // Les projets de l'année : ceux dont la période touche l'année (un projet en cours sans fin continue).
          projets={deLaSociete(projets).filter((p) => p.debut <= `${annee}-12-31` && (p.fin ?? (p.statut === 'en_cours' ? '9999-12-31' : p.debut)) >= `${annee}-01-01`)}
          jour={jour}
          retour={retour}
          annee={annee}
        />
      )}
    </>
  )
}

// ---------- Vue « À faire » ----------

// Une ligne : sa date, son type, son titre, où elle est (projet, page, société), qui doit agir et son état.
function LigneElement({ e }: { e: ElementPlanning }) {
  const t = TYPES_ELEMENT[e.genre]
  return (
    <li className="pj-lien-ligne pj-el">
      <Link href={e.href} scroll={false}>
        {e.date ? (
          <DateTache iso={e.date} />
        ) : (
          <span className="pj-date">
            <b>—</b>
          </span>
        )}
        <span className="pj-ic">
          <Icone nom={t.icone} taille={17} />
        </span>
        <div className="deux-lignes pj-flex">
          <span className="fort pj-el-titre">{e.titre}</span>
          <span className="ligne pj-el-ou">
            <span className="petit pj-el-type">{t.nom}</span>
            {e.page ? <Chemin page={e.page} projet={e.projet} /> : <span className="petit">{e.projet}</span>}
            {e.heure && <span className="petit">à {e.heure}</span>}
            <span className="petit">· {e.societe}</span>
          </span>
        </div>
        {e.qui && (
          <span className="pj-resp">
            <Icone nom="personne" taille={13} />
            {e.qui}
          </span>
        )}
        <div className="pj-droite pj-el-etat">
          <Pastille genre={e.etat.genre} icone={e.etat.icone}>
            {e.etat.label}
          </Pastille>
          {e.sous && <span className="petit">{e.sous}</span>}
        </div>
      </Link>
    </li>
  )
}

function AFaire({ elements, jour, etat }: { elements: ElementPlanning[]; jour: string; etat: string }) {
  const groupes = grouperAFaire(elements, jour)
  const total = groupes.reduce((n, g) => n + g.elements.length, 0)
  const sansDate = groupes.find((g) => g.titre === 'Sans date')?.elements.length ?? 0
  const compte = etat === 'retard' ? `${total} en retard` : etat === 'attente' ? `${total} en attente du client` : `${pluriel(total, 'élément')}${total && sansDate === total ? (total > 1 ? ', tous sans date' : ', sans date') : sansDate ? `, dont ${sansDate} sans date` : ''}`
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>À faire</h2>
        <span className="pj-compte">{compte}</span>
      </div>
      <div className="pj-bord pj-defile haut">
        {total ? (
          <ul className="pj-liste">
            {groupes.flatMap((g) => [
              <li key={g.titre} className="pj-mois">
                {g.titre} · {g.elements.length}
              </li>,
              ...g.elements.map((e) => <LigneElement key={e.cle} e={e} />),
            ])}
          </ul>
        ) : (
          <p className="sous" style={{ padding: '14px 24px' }}>
            Rien à faire.
          </p>
        )}
      </div>
    </section>
  )
}

// ---------- Vue « Calendrier » ----------

const NOMS_JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
const versIso = (d: Date) => d.toISOString().slice(0, 10)

// Le mois en semaines du dimanche au samedi ; vendredi et samedi, le week-end en Algérie, en colonnes étroites. Ce qui est
// fait reste à sa date, en gris.
function Calendrier({ elements, jour, mois, lienMois, lienSansDate }: { elements: ElementPlanning[]; jour: string; mois: string; lienMois: (m: string) => string; lienSansDate: string }) {
  const premier = new Date(`${mois}-01T00:00:00Z`)
  const debut = new Date(premier)
  debut.setUTCDate(premier.getUTCDate() - premier.getUTCDay())
  const dernier = new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth() + 1, 0))
  const fin = new Date(dernier)
  fin.setUTCDate(dernier.getUTCDate() + (6 - dernier.getUTCDay()))
  const jours: string[] = []
  for (const d = new Date(debut); d <= fin; d.setUTCDate(d.getUTCDate() + 1)) jours.push(versIso(d))
  const parJour = new Map<string, ElementPlanning[]>()
  for (const e of [...elements].sort((a, b) => Number(a.fait) - Number(b.fait) || a.heure.localeCompare(b.heure) || a.titre.localeCompare(b.titre)))
    if (e.date) parJour.set(e.date, [...(parJour.get(e.date) ?? []), e])
  const sansDate = elements.filter((e) => !e.fait && !e.date).length
  return (
    <section className="pile">
      <div className="pj-barre">
        <div className="pj-legende">
          {GENRES_ELEMENT.map((g) => (
            <span key={g}>
              <Icone nom={TYPES_ELEMENT[g].icone} taille={14} />
              {TYPES_ELEMENT[g].nom}
            </span>
          ))}
        </div>
        <div className="ligne" style={{ gap: 8 }}>
          {sansDate > 0 && (
            <Link className="btn controle petit" href={lienSansDate} scroll={false}>
              {sansDate} sans date
            </Link>
          )}
          <Link className="btn controle petit" href={lienMois(jour.slice(0, 7))} scroll={false}>
            Aujourd’hui
          </Link>
          <Link className="btn-icone controle" href={lienMois(moisVoisin(mois, -1))} aria-label="Mois précédent" scroll={false}>
            <Icone nom="gauche" taille={18} />
          </Link>
          <span className="fort" style={{ minWidth: 140, textAlign: 'center', fontSize: 17 }}>
            {nomMois(`${mois}-01`)}
          </span>
          <Link className="btn-icone controle" href={lienMois(moisVoisin(mois, 1))} aria-label="Mois suivant" scroll={false}>
            <Icone nom="droite" taille={18} />
          </Link>
        </div>
      </div>
      <div className="pj-cal-cadre">
        <div className="pj-cal-tete">
          {NOMS_JOURS.map((j, i) => (
            <div key={j} className={i >= 5 ? 'we' : undefined}>
              {j}
            </div>
          ))}
        </div>
        <div className="pj-cal">
          {jours.map((d) => {
            const liste = parJour.get(d) ?? []
            const semaine = new Date(`${d}T00:00:00Z`).getUTCDay()
            const cls = ['pj-jour', d.slice(0, 7) !== mois ? 'hors' : '', semaine >= 5 ? 'we' : '', d === jour ? 'auj' : ''].filter(Boolean).join(' ')
            return (
              <div key={d} className={cls}>
                <span className="num">{Number(d.slice(8, 10))}</span>
                {liste.slice(0, 3).map((e) => (
                  <Link key={e.cle} className={`pj-puce${e.fait ? ' fait' : e.etat.genre === 'alerte' ? ' retard' : e.etat.genre === 'attention' ? ' attente' : ''}`} href={e.href} scroll={false} title={`${TYPES_ELEMENT[e.genre].nom} : ${e.titre}`}>
                    <Icone nom={TYPES_ELEMENT[e.genre].icone} taille={13} />
                    <span className="t">
                      {e.heure ? `${e.heure} ` : ''}
                      {e.titre}
                    </span>
                  </Link>
                ))}
                {liste.length > 3 && (
                  <span className="pj-plus">
                    +{liste.length - 3} {liste.length > 4 ? 'autres' : 'autre'}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

// ---------- Vue « Projets » ----------

// La carte d'un projet du groupe : sa société, son avancement, ce qui reste à faire, sa prochaine échéance et son document.
function CarteProjetGroupe({ p, jour, retour }: { p: ProjetPlanning; jour: string; retour: string }) {
  const elements = elementsDuProjet(p, jour, retour)
  const reste = elements.filter((e) => !e.fait)
  const retards = reste.filter((e) => e.retard).length
  const sansDate = reste.filter((e) => !e.date).length
  const prochaine = reste.filter((e) => e.date && e.date >= jour).sort((a, b) => (a.date as string).localeCompare(b.date as string) || a.heure.localeCompare(b.heure))[0]
  const a = avancementProjet(p.taches, p.pages)
  const bloques = aDebloquer(elements)
  const pages = p.pages.filter((x) => x.suivi !== 'reattribuee')
  const court = (titre: string) => {
    const debut = titre.split(',')[0]
    return debut.length > 30 ? `${debut.slice(0, 28).trimEnd()}…` : debut
  }
  return (
    <Link className="carte pj-carte" href={`/clients/${p.client_id}/projets/${p.id}`}>
      <div className="ligne entre">
        <span className="pj-ic">
          <Icone nom="dossier" taille={18} />
        </span>
        <PastilleStatut m={p} />
      </div>
      <div className="deux-lignes">
        <span className="pj-titre">{p.nom}</span>
        <span className="petit">
          {p.societe} · {dateFr(p.debut)}
        </span>
      </div>
      <JaugeProjet fait={a.fait} total={a.total} mot="élément" />
      <div className="pj-faits">
        <div className="ligne entre">
          <span className="petit">À faire</span>
          <span className="fort">{!reste.length ? 'Rien' : retards ? `${reste.length}, dont ${retards} en retard` : sansDate === reste.length ? `${reste.length}, sans date` : reste.length}</span>
        </div>
        <div className="ligne entre">
          <span className="petit">Prochaine échéance</span>
          <span className="fort">{prochaine ? `${jourMois(prochaine.date as string)}, ${court(prochaine.titre)}` : 'Aucune'}</span>
        </div>
        <div className="ligne entre">
          <span className="petit">Lié à</span>
          <span className="fort">{p.lie || 'Aucun document'}</span>
        </div>
      </div>
      <span className="petit">{pages.length ? pages.map((x) => x.titre).join(', ') : 'Aucune page'}</span>
      <div className="ligne entre pj-pied">
        <span />
        {bloques > 0 && p.statut !== 'termine' ? (
          <Pastille genre="attention" icone="horloge">
            {bloques} à débloquer
          </Pastille>
        ) : null}
      </div>
    </Link>
  )
}

function Projets({ projets, jour, retour, annee }: { projets: ProjetPlanning[]; jour: string; retour: string; annee: string }) {
  if (!projets.length)
    return (
      <div className="pj-vide">
        <Icone nom="dossier" taille={24} />
        <span className="fort">Aucun projet en {annee}.</span>
      </div>
    )
  return (
    <div className="pj-galerie">
      {projets.map((p) => (
        <CarteProjetGroupe key={p.id} p={p} jour={jour} retour={retour} />
      ))}
    </div>
  )
}
