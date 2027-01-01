'use client'

// Les fenêtres des projets des clients (maquettes validées le 18/12/2026) : nouveau projet, modifier, dupliquer, supprimer ;
// le brief et ses objectifs ; une page ; une tâche ; un bloc de détails ; une vidéo ; un visuel ; les pubs d'une vidéo ;
// le suivi d'une vidéo (reporter, réattribuer, annuler) ; et les notes internes, enregistrées en quittant la zone.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ajouterPage,
  annulerPage,
  annulerVideo,
  annulerVisuel,
  commenterVisuel,
  creerMission,
  demanderRetouche,
  dupliquerMission,
  enregistrerBloc,
  enregistrerNotes,
  enregistrerPublication,
  enregistrerTache,
  enregistrerVideo,
  enregistrerVisuel,
  lierPubs,
  modifierBrief,
  modifierMission,
  modifierObjectifs,
  modifierPage,
  reattribuerPage,
  reattribuerVideo,
  reattribuerVisuel,
  reporterPage,
  reporterVideo,
  reporterVisuel,
  supprimerBloc,
  supprimerMission,
  supprimerPage,
  supprimerPublication,
  supprimerTache,
  supprimerVideo,
  supprimerVisuel,
  retirerFichierVisuel,
  validerVisuel,
} from '@/app/(app)/clients/projets-actions'
import {
  BRIEF_CHAMPS,
  BRIEF_PAGE_CHAMPS,
  ETATS_TACHE,
  FORMATS_PUBLICATION,
  FORMATS_VIDEO,
  FORMATS_VISUEL,
  OBJECTIFS_VIDEO,
  PAGES_TYPES,
  PLATEFORMES,
  STATUTS_PUBLICATION,
  STATUTS_VIDEO,
  STATUTS_VISUEL,
  type Bloc,
  type EntreeJournal,
  type EnvoiPublication,
  type GenreBloc,
  type Mission,
  type PageMission,
  type Plateforme,
  type Publication,
  type Tache,
  type Video,
  type Visuel,
} from '@/lib/missions'
import { pageDeLEnvoi, verifierEnvoi, type ContexteEnvoi, type SaisieEnvoi, type Verif } from '@/lib/envoi-publications'
import type { Etat } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { ListeJournal } from './JournalSuivi'
import { LienMonteur } from './LienMonteur'
import { VideoFinale } from './VideoFinale'
import { Champ, Icone, Message, Segment, classeBouton, type NomIcone } from './ui'

const dateFr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

function Actions({ retour, label, enCours, icone = 'coche' }: { retour: string; label: string; enCours: boolean; icone?: NomIcone }) {
  return (
    <div className="actions">
      <Link href={retour} className={classeBouton()} scroll={false}>
        Annuler
      </Link>
      <button type="submit" className={classeBouton('principal')} disabled={enCours}>
        <Icone nom={icone} />
        {label}
      </button>
    </div>
  )
}

function Titre({ titre, sous }: { titre: string; sous?: string }) {
  return (
    <div className="pile" style={{ gap: 2 }}>
      <h1 id="titre">{titre}</h1>
      {sous && <p className="sous">{sous}</p>}
    </div>
  )
}

// Un bouton « Supprimer » à part, sous la fenêtre (deux formulaires ne s'emboîtent pas).
function Supprimer({ action, champs, label }: { action: (e: Etat, f: FormData) => Promise<Etat>; champs: Record<string, string>; label: string }) {
  const [etat, faire, enCours] = useActionState(action, {})
  const [sur, setSur] = useState(false)
  return (
    <form action={faire} className="pile" style={{ gap: 8 }}>
      {Object.entries(champs).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {sur ? (
        <div className="ligne" style={{ gap: 8 }}>
          <span className="sous">Sûr ?</span>
          <button type="submit" className={classeBouton('secondaire', 'petit')} disabled={enCours}>
            <Icone nom="corbeille" taille={15} />
            Oui, supprimer
          </button>
          <button type="button" className={classeBouton('nu', 'petit')} onClick={() => setSur(false)}>
            Non
          </button>
        </div>
      ) : (
        <button type="button" className={classeBouton('nu', 'petit')} style={{ alignSelf: 'flex-start' }} onClick={() => setSur(true)}>
          <Icone nom="corbeille" taille={15} />
          {label}
        </button>
      )}
    </form>
  )
}

// ---------- Choix qui change de page (année des projets) ----------

export function ChoixAnnee({ annees, valeur, lien }: { annees: string[]; valeur: string; lien: string }) {
  const router = useRouter()
  return (
    <select className="choix" style={{ width: 150 }} aria-label="Année" value={valeur} onChange={(e) => router.push(`${lien}${e.target.value}`, { scroll: false })}>
      {annees.map((a) => (
        <option key={a} value={a}>
          {a}
        </option>
      ))}
    </select>
  )
}

// ---------- Nouveau projet, modifier, dupliquer, supprimer ----------

export type ChoixLiens = { devis: { id: string; numero: string; date: string; detail: string }[]; factures: { id: string; numero: string; date: string; detail: string }[] }
export type ChoixBudget = { id: string; libelle: string }

function ChampsProjet({ v, choix, budgets }: { v: Partial<Record<string, string>>; choix: ChoixLiens; budgets: ChoixBudget[] }) {
  return (
    <>
      <div className="rangee">
        <Champ id="nom" label="Nom du projet" taille="plein" defaultValue={v.nom} maxLength={120} placeholder="Campagne d’été 2027" required />
      </div>
      <div className="rangee">
        <Champ id="debut" label="Début" type="date" taille="court" defaultValue={v.debut} required />
        <Champ id="fin" label="Fin prévue" type="date" taille="court" defaultValue={v.fin} />
      </div>
      <div className="rangee">
        <div className="champ">
          <label htmlFor="lien">Lié au devis ou à la facture</label>
          <select id="lien" name="lien" className="choix" defaultValue={v.lien ?? ''}>
            <option value="">Aucun pour l’instant</option>
            {choix.devis.length > 0 && (
              <optgroup label="Devis">
                {choix.devis.map((d) => (
                  <option key={d.id} value={`devis:${d.id}`}>
                    {d.numero}, {d.detail}, du {dateFr(d.date)}
                  </option>
                ))}
              </optgroup>
            )}
            {choix.factures.length > 0 && (
              <optgroup label="Factures">
                {choix.factures.map((f) => (
                  <option key={f.id} value={`facture:${f.id}`}>
                    {f.numero}, du {dateFr(f.date)}
                    {f.detail ? `, ${f.detail.slice(0, 40)}` : ''}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
        <div className="champ">
          <label htmlFor="budget_id">Budget Ads (plan média)</label>
          <select id="budget_id" name="budget_id" className="choix" defaultValue={v.budget_id ?? ''}>
            <option value="">Aucun</option>
            {budgets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.libelle}
              </option>
            ))}
          </select>
        </div>
      </div>
    </>
  )
}

// « societes » : ouvert depuis un groupe (31/12/2026), la fenêtre demande la société ; ses devis, ses factures et ses budgets
// suivent le choix.
export type SocieteChoix = { id: string; nom: string; choix: ChoixLiens; budgets: ChoixBudget[] }
function FormulaireNouveau({ clientId, clientNom, choix, budgets, societes, retour }: { clientId: string; clientNom: string; choix: ChoixLiens; budgets: ChoixBudget[]; societes?: SocieteChoix[]; retour?: string }) {
  const [etat, action, enCours] = useActionState(creerMission, {})
  const v = etat.valeurs ?? {}
  const [societe, setSociete] = useState(clientId)
  const choisie = societes?.find((x) => x.id === societe)
  // Après une erreur, les pages cochées reviennent cochées (la liste est renvoyée en une ligne).
  const cochee = (g: string) => (etat.valeurs ? (etat.valeurs.pages ?? '').split(',').includes(g) : true)
  return (
    <>
      <Titre titre="Nouveau projet" sous={clientNom} />
      <form action={action}>
        <input type="hidden" name="client_id" value={societes ? societe : clientId} />
        {societes && (
          <div className="rangee">
            <div className="champ">
              <label htmlFor="societe">Société</label>
              <select id="societe" className="choix" value={societe} onChange={(e) => setSociete(e.target.value)} required>
                <option value="" disabled>
                  Choisir la société
                </option>
                {societes.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <ChampsProjet v={v} choix={societes ? (choisie?.choix ?? { devis: [], factures: [] }) : choix} budgets={societes ? (choisie?.budgets ?? []) : budgets} />
        <fieldset className="champ">
          <legend>Pages du projet</legend>
          <div className="cases">
            {PAGES_TYPES.map((p) => (
              <label key={p.genre} className="case">
                <input type="checkbox" name="pages" value={p.genre} defaultChecked={cochee(p.genre)} />
                {p.titre}
              </label>
            ))}
          </div>
        </fieldset>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour ?? `/clients/${clientId}?onglet=projets`} label="Créer le projet" enCours={enCours} icone="plus" />
      </form>
    </>
  )
}
export function FormNouvelleMission(props: { clientId: string; clientNom: string; choix: ChoixLiens; budgets: ChoixBudget[] }) {
  return (
    <ANeuf>
      <FormulaireNouveau {...props} />
    </ANeuf>
  )
}

// Nouveau projet depuis la fiche d'un groupe : la même fenêtre, avec la société à choisir.
export function FormNouveauProjetGroupe({ groupeNom, societes, defaut, retour }: { groupeNom: string; societes: SocieteChoix[]; defaut: string; retour: string }) {
  return (
    <ANeuf>
      <FormulaireNouveau clientId={defaut} clientNom={groupeNom} choix={{ devis: [], factures: [] }} budgets={[]} societes={societes} retour={retour} />
    </ANeuf>
  )
}

export function FormModifierMission({ m, choix, budgets, retour }: { m: Mission; choix: ChoixLiens; budgets: ChoixBudget[]; retour: string }) {
  const [etat, action, enCours] = useActionState(modifierMission, {})
  const v = etat.valeurs ?? {
    nom: m.nom,
    debut: m.debut,
    fin: m.fin ?? '',
    lien: m.devis_id ? `devis:${m.devis_id}` : m.facture_id ? `facture:${m.facture_id}` : '',
    budget_id: m.budget_id ?? '',
    statut: m.statut,
  }
  return (
    <>
      <Titre titre="Modifier le projet" sous={m.nom} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="retour" value={retour} />
        <ChampsProjet v={v} choix={choix} budgets={budgets} />
        <div className="rangee">
          <Segment
            nom="statut"
            label="Statut"
            options={[
              ['en_cours', 'En cours'],
              ['termine', 'Terminé'],
            ]}
            valeur={v.statut === 'termine' ? 'termine' : 'en_cours'}
          />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Enregistrer" enCours={enCours} />
      </form>
      <Link href={`/clients/${m.client_id}/projets/${m.id}/supprimer`} className={classeBouton('nu', 'petit')} style={{ alignSelf: 'flex-start' }} scroll={false}>
        <Icone nom="corbeille" taille={15} />
        Supprimer ce projet
      </Link>
    </>
  )
}

export function FormSupprimerMission({ m }: { m: Mission }) {
  const [etat, action, enCours] = useActionState(supprimerMission, {})
  return (
    <>
      <Titre titre="Supprimer le projet" sous={m.nom} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <p className="remarque">
          <Icone nom="alerte" taille={16} />
          <span>Ses pages, ses détails et ses tâches partent avec lui, et le client ne le voit plus. Le devis, la facture et le budget restent.</span>
        </p>
        <div className="rangee">
          <Champ id="confirmation" label={`Écris « ${m.nom} » pour confirmer`} taille="plein" autoComplete="off" required />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`/clients/${m.client_id}/projets/${m.id}`} label="Supprimer" enCours={enCours} icone="corbeille" />
      </form>
    </>
  )
}

export function FormDupliquerMission({ m, debutPropose }: { m: Mission; debutPropose: string }) {
  const [etat, action, enCours] = useActionState(dupliquerMission, {})
  const v = etat.valeurs ?? { nom: m.nom, debut: debutPropose }
  return (
    <>
      <Titre titre="Dupliquer le projet" sous={`${m.nom} : son brief, ses pages, leurs détails et ses tâches`} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <div className="rangee">
          <Champ id="nom" label="Nom du nouveau projet" taille="plein" defaultValue={v.nom} maxLength={120} required />
        </div>
        <div className="rangee">
          <Champ id="debut" label="Début" type="date" taille="court" defaultValue={v.debut} required />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Les dates des tâches suivent le nouveau début. Tout repart à faire, en brouillon, sans pubs liées.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`/clients/${m.client_id}/projets/${m.id}`} label="Dupliquer" enCours={enCours} icone="copier" />
      </form>
    </>
  )
}

// ---------- Le brief et les objectifs ----------

export function FormBrief({ m, retour }: { m: Mission; retour: string }) {
  const [etat, action, enCours] = useActionState(modifierBrief, {})
  const v = etat.valeurs ?? (m.brief as unknown as Record<string, string>)
  const aides: Record<string, string> = {
    objectif: 'Ce que le projet doit faire pour le client.',
    positionnement: 'Comment la marque doit être perçue.',
    cible: 'À qui on parle.',
    message: 'La phrase qu’on veut faire retenir.',
    livrables: 'Ce que le client reçoit.',
  }
  return (
    <>
      <Titre titre="Brief du projet" sous={m.nom} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="retour" value={retour} />
        {BRIEF_CHAMPS.map(([cle, label]) => (
          <div key={cle} className="champ plein">
            <label htmlFor={cle}>{label}</label>
            <textarea id={cle} name={cle} className="saisie basse" rows={2} maxLength={1200} defaultValue={v[cle] ?? ''} placeholder={aides[cle]} />
          </div>
        ))}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Enregistrer" enCours={enCours} />
      </form>
    </>
  )
}

// Les objectifs chiffrés : ce qu'on vise, et ce que ça mesure parmi les résultats des campagnes du budget.
export function FormObjectifs({ m, genres, retour }: { m: Mission; genres: string[]; retour: string }) {
  const [etat, action, enCours] = useActionState(modifierObjectifs, {})
  const lignes = Array.from({ length: 6 }, (_, i) => m.objectifs[i] ?? null)
  const v = etat.valeurs
  const choix = Array.from(new Set([...genres, ...m.objectifs.map((o) => o.resultats)].filter(Boolean)))
  const [nb, setNb] = useState(Math.max(1, Math.min(6, m.objectifs.length + (m.objectifs.length < 6 ? 1 : 0))))
  return (
    <>
      <Titre titre="Objectifs chiffrés" sous={`${m.nom} : comparés aux résultats des campagnes du budget du projet`} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="retour" value={retour} />
        {lignes.slice(0, nb).map((o, i) => (
          <div key={i} className="rangee en-ligne">
            <input type="hidden" name={`id_${i}`} value={o?.id ?? ''} />
            <Champ id={`label_${i}`} label="Objectif" defaultValue={v?.[`label_${i}`] ?? o?.label ?? ''} maxLength={80} placeholder="Messages WhatsApp" />
            <Champ id={`cible_${i}`} label="Cible" taille="court" inputMode="decimal" defaultValue={v?.[`cible_${i}`] ?? (o ? String(o.cible) : '')} placeholder="800" />
            <div className="champ">
              <label htmlFor={`mesure_${i}`}>Mesure</label>
              <select id={`mesure_${i}`} name={`mesure_${i}`} className="choix" defaultValue={v?.[`mesure_${i}`] ?? o?.mesure ?? 'resultats'}>
                <option value="resultats">Nombre de résultats</option>
                <option value="cout">Coût par résultat (DA, au plus)</option>
              </select>
            </div>
            <div className="champ">
              <label htmlFor={`resultats_${i}`}>Résultats</label>
              <select id={`resultats_${i}`} name={`resultats_${i}`} className="choix" defaultValue={v?.[`resultats_${i}`] ?? o?.resultats ?? choix[0] ?? ''}>
                {choix.length === 0 && <option value="">Aucune campagne dans le budget</option>}
                {choix.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        {nb < 6 && (
          <button type="button" className={classeBouton('nu', 'petit')} style={{ alignSelf: 'flex-start' }} onClick={() => setNb(nb + 1)}>
            <Icone nom="plus" taille={15} />
            Ajouter un objectif
          </button>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Laisse une ligne vide pour la retirer.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Enregistrer" enCours={enCours} />
      </form>
    </>
  )
}

// ---------- Les pages ----------

export function FormAjouterPage({ m, retour }: { m: Mission & { pages: PageMission[] }; retour: string }) {
  const [etat, action, enCours] = useActionState(ajouterPage, {})
  // Une page partie dans un autre projet ne laisse qu'une trace : sa place se reprend.
  const manquantes = PAGES_TYPES.filter((p) => !m.pages.some((x) => x.genre === p.genre && x.suivi !== 'reattribuee'))
  const [genre, setGenre] = useState<string>(etat.valeurs?.genre ?? manquantes[0]?.genre ?? 'libre')
  return (
    <>
      <Titre titre="Ajouter une page" sous={m.nom} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <fieldset className="champ">
          <legend>Page</legend>
          <div className="pile" style={{ gap: 8 }}>
            {manquantes.map((p) => (
              <label key={p.genre} className="case">
                <input type="radio" name="genre" value={p.genre} checked={genre === p.genre} onChange={() => setGenre(p.genre)} />
                {p.titre}
              </label>
            ))}
            <label className="case">
              <input type="radio" name="genre" value="libre" checked={genre === 'libre'} onChange={() => setGenre('libre')} />
              Une page libre
            </label>
          </div>
        </fieldset>
        {genre === 'libre' && (
          <div className="rangee">
            <Champ id="titre" label="Titre de la page" taille="plein" defaultValue={etat.valeurs?.titre} maxLength={80} placeholder="Contenu organique" required />
          </div>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Ajouter la page" enCours={enCours} icone="plus" />
      </form>
    </>
  )
}

export function FormModifierPage({ m, page, retour }: { m: Mission; page: PageMission; retour: string }) {
  const [etat, action, enCours] = useActionState(modifierPage, {})
  const v = etat.valeurs ?? { titre: page.titre, echeance: page.echeance ?? '', ...(page.brief as unknown as Record<string, string>) }
  return (
    <>
      <Titre titre="Brief de la page" sous={`${m.nom} : ${page.titre}`} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="retour" value={retour} />
        <div className="rangee">
          <Champ id="titre" label="Titre de la page" defaultValue={v.titre} maxLength={80} required />
          <Champ id="echeance" label="Échéance" type="date" taille="court" defaultValue={v.echeance} />
        </div>
        {BRIEF_PAGE_CHAMPS.map(([cle, label]) => (
          <div key={cle} className="champ plein">
            <label htmlFor={cle}>{label}</label>
            <textarea id={cle} name={cle} className="saisie basse" rows={2} maxLength={1200} defaultValue={v[cle] ?? ''} />
          </div>
        ))}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Enregistrer" enCours={enCours} />
      </form>
      <Supprimer action={supprimerPage} champs={{ mission_id: m.id, page_id: page.id }} label="Supprimer cette page" />
    </>
  )
}

// ---------- Les tâches ----------

export function FormTache({ m, tache, pageDefaut, retour }: { m: Mission & { pages: PageMission[] }; tache: Tache | null; pageDefaut: string; retour: string }) {
  const [etat, action, enCours] = useActionState(enregistrerTache, {})
  const v = etat.valeurs
  const [responsable, setResponsable] = useState(v?.responsable ?? tache?.responsable ?? 'moi')
  const [etatTache, setEtatTache] = useState(v?.etat ?? tache?.etat ?? 'afaire')
  const changerResponsable = (r: string) => {
    setResponsable(r)
    // Une nouvelle tâche du client attend sa réponse.
    if (!tache && r === 'client' && etatTache === 'afaire') setEtatTache('attente')
    if (!tache && r === 'moi' && etatTache === 'attente') setEtatTache('afaire')
  }
  return (
    <>
      <Titre titre={tache ? 'Modifier la tâche' : 'Nouvelle tâche'} sous={m.nom} />
      {tache?.faite_par_client && (tache.reponse || tache.reponse_fichiers.length > 0) && (
        <div className="pj-fichier" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 8 }}>
          <span className="petit fort">Réponse du client{tache.fait_le ? `, le ${dateFr(tache.fait_le.slice(0, 10))}` : ''}</span>
          {tache.reponse && <span style={{ whiteSpace: 'pre-line' }}>{tache.reponse}</span>}
          {tache.reponse_fichiers.map((f) => (
            <a key={f.url} className="pj-lien" href={f.url} target="_blank" rel="noopener noreferrer">
              <Icone nom="trombone" taille={15} />
              {f.nom || 'Fichier'}
            </a>
          ))}
        </div>
      )}
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="retour" value={retour} />
        {tache && <input type="hidden" name="id" value={tache.id} />}
        <div className="rangee">
          <Champ id="titre" label="Tâche" taille="plein" defaultValue={v?.titre ?? tache?.titre} maxLength={120} placeholder="Envoyer les photos de l’équipe" required />
        </div>
        <div className="rangee">
          <div className="champ">
            <label htmlFor="page_id">Page</label>
            <select id="page_id" name="page_id" className="choix" defaultValue={v?.page_id ?? (tache ? (tache.page_id ?? '') : pageDefaut)}>
              <option value="">Brief</option>
              {m.pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titre}
                </option>
              ))}
            </select>
          </div>
          <Champ id="date" label="Date" type="date" taille="court" defaultValue={v?.date ?? tache?.date} required />
        </div>
        <div className="rangee">
          <Segment
            nom="responsable"
            label="Qui la fait"
            options={[
              ['moi', 'Moi'],
              ['client', 'Le client'],
            ]}
            valeur={responsable}
            surChoix={changerResponsable}
          />
          <div className="champ">
            <label htmlFor="etat">État</label>
            <select id="etat" name="etat" className="choix" value={etatTache} onChange={(e) => setEtatTache(e.target.value as typeof etatTache)}>
              {ETATS_TACHE.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="case">
          <input type="checkbox" name="cle" defaultChecked={v ? v.cle === 'on' : (tache?.cle ?? false)} />
          Étape clé : le client la voit dans son planning
        </label>
        {responsable === 'client' && (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Le client la voit dans son espace et la marque « C’est fait », avec un message ou un fichier s’il veut.</span>
          </p>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label={tache ? 'Enregistrer' : 'Ajouter la tâche'} enCours={enCours} icone={tache ? 'coche' : 'plus'} />
      </form>
      {tache && <Supprimer action={supprimerTache} champs={{ mission_id: m.id, id: tache.id, retour }} label="Supprimer la tâche" />}
    </>
  )
}

// ---------- Les détails d'une page ----------

const GENRES_BLOC: [GenreBloc, string][] = [
  ['texte', 'Texte'],
  ['image', 'Image'],
  ['fichier', 'Fichier'],
  ['lien', 'Lien'],
]

export function FormBloc({ m, page, bloc, genre, retour }: { m: Mission; page: PageMission; bloc: Bloc | null; genre: GenreBloc; retour: string }) {
  const [etat, action, enCours] = useActionState(enregistrerBloc, {})
  const v = etat.valeurs
  const [choix, setChoix] = useState<GenreBloc>(((v?.genre as GenreBloc) ?? bloc?.genre ?? genre) || 'texte')
  return (
    <>
      <Titre titre={bloc ? 'Modifier le bloc' : 'Ajouter aux détails'} sous={`${m.nom} : ${page.titre}`} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="retour" value={retour} />
        {bloc && <input type="hidden" name="id" value={bloc.id} />}
        <div className="rangee">
          <Segment nom="genre" label="Genre" options={GENRES_BLOC} valeur={choix} surChoix={(g) => setChoix(g as GenreBloc)} />
        </div>
        <div className="rangee">
          <Champ id="titre" label={choix === 'texte' ? 'Titre (facultatif)' : 'Nom'} taille="plein" defaultValue={v?.titre ?? bloc?.titre} maxLength={120} placeholder={choix === 'texte' ? 'Le plan en 3 temps' : choix === 'image' ? 'Visuel de référence' : choix === 'fichier' ? 'Charte graphique (PDF)' : 'Dossier de la charte'} />
        </div>
        {choix === 'texte' ? (
          <>
            <div className="champ plein">
              <label htmlFor="texte">Texte</label>
              <textarea id="texte" name="texte" className="saisie" rows={7} maxLength={4000} defaultValue={v?.texte ?? bloc?.texte ?? ''} placeholder={'1. Décembre : Partager\nCoulisses de fin d’année, questions fréquentes.\n\n- Facebook et Instagram : 3 publications par semaine'} />
            </div>
            <p className="remarque">
              <Icone nom="info" taille={16} />
              <span>« - » au début d’une ligne fait une puce ; « 1. » commence une étape numérotée, décrite par les lignes qui suivent.</span>
            </p>
          </>
        ) : (
          <div className="rangee">
            <Champ id="url" label={choix === 'image' ? 'Adresse de l’image' : choix === 'fichier' ? 'Adresse du fichier (Drive…)' : 'Adresse du lien'} taille="plein" type="url" defaultValue={v?.url ?? bloc?.url} maxLength={500} placeholder="https://" required />
          </div>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label={bloc ? 'Enregistrer' : 'Ajouter'} enCours={enCours} icone={bloc ? 'coche' : 'plus'} />
      </form>
      {bloc && <Supprimer action={supprimerBloc} champs={{ mission_id: m.id, page_id: page.id, id: bloc.id, retour }} label="Supprimer ce bloc" />}
    </>
  )
}

// ---------- Stratégie créatives : une vidéo ----------

// « origine » : l'adresse du site, pour écrire le lien du monteur.
export function FormVideo({ m, page, video, retour, origine }: { m: Mission; page: PageMission; video: Video | null; retour: string; origine: string }) {
  const [etat, action, enCours] = useActionState(enregistrerVideo, {})
  const v = etat.valeurs
  const depart = video?.plans.length ? video.plans : []
  const [nb, setNb] = useState(Math.min(20, Math.max(2, depart.length + 1)))
  return (
    <>
      <Titre titre={video ? 'Modifier la vidéo' : 'Ajouter une vidéo'} sous={`${m.nom} : ${page.titre}`} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="retour" value={retour} />
        {video && <input type="hidden" name="id" value={video.id} />}
        <div className="rangee">
          <Champ id="titre" label="Titre de la vidéo" taille="plein" defaultValue={v?.titre ?? video?.titre} maxLength={120} required />
        </div>
        <div className="rangee en-ligne">
          <div className="champ">
            <label htmlFor="format">Format</label>
            <select id="format" name="format" className="choix" defaultValue={v?.format ?? video?.format ?? FORMATS_VIDEO[0]}>
              {FORMATS_VIDEO.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <Champ id="duree" label="Durée" taille="court" inputMode="numeric" unite="s" defaultValue={v?.duree ?? (video?.duree ? String(video.duree) : '')} />
          <div className="champ">
            <label htmlFor="objectif">Objectif</label>
            <select id="objectif" name="objectif" className="choix" defaultValue={v?.objectif ?? video?.objectif ?? ''}>
              <option value="">Aucun</option>
              {OBJECTIFS_VIDEO.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor="statut">Statut</label>
            <select id="statut" name="statut" className="choix" defaultValue={v?.statut ?? video?.statut ?? 'script'}>
              {STATUTS_VIDEO.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="rangee">
          <Champ id="prevue" label="Prévue le" type="date" taille="court" defaultValue={v?.prevue ?? video?.prevue ?? ''} />
          <Champ id="publiee_le" label="Publiée le" type="date" taille="court" defaultValue={v?.publiee_le ?? video?.publiee_le ?? ''} />
        </div>
        <fieldset className="champ plein">
          <legend>Plan par plan</legend>
          <div className="pj-plans-saisie">
            {Array.from({ length: nb }, (_, i) => {
              const p = depart[i]
              return (
                <div key={i} className="pj-plan-ligne">
                  <input name={`temps_${i}`} className="saisie" aria-label={`Temps du plan ${i + 1}`} placeholder={i === 0 ? '0–3 s' : '3–12 s'} maxLength={20} defaultValue={v?.[`temps_${i}`] ?? p?.temps ?? ''} />
                  <input name={`image_${i}`} className="saisie" aria-label={`Image du plan ${i + 1}`} placeholder="À l’image" maxLength={400} defaultValue={v?.[`image_${i}`] ?? p?.image ?? ''} />
                  <input name={`voix_${i}`} className="saisie" aria-label={`Voix off et texte du plan ${i + 1}`} placeholder="Voix off et texte" maxLength={400} defaultValue={v?.[`voix_${i}`] ?? p?.voix ?? ''} />
                </div>
              )
            })}
            {nb < 20 && (
              <button type="button" className={classeBouton('nu', 'petit')} style={{ alignSelf: 'flex-start' }} onClick={() => setNb(nb + 1)}>
                <Icone nom="plus" taille={15} />
                Ajouter un plan
              </button>
            )}
          </div>
        </fieldset>
        <div className="rangee">
          <Champ id="cta" label="Appel à l’action" defaultValue={v?.cta ?? video?.cta} maxLength={200} />
          <Champ id="musique" label="Musique" defaultValue={v?.musique ?? video?.musique} maxLength={200} />
        </div>
        {/* La vidéo finale (maquette validée le 31/12/2026) : celle que Rubis publie. */}
        {video && !video.suivi && (
          <VideoFinale mission={m.id} page={page.id} video={video.id} fichier={video.fichier} format={video.format}>
            {/* Proposition validée le 31/12/2026 : le monteur la dépose par un lien, comme le designer. */}
            {page.genre === 'creatives' && !page.suivi && <LienMonteur mission={m.id} page={page.id} jeton={page.partage} origine={origine} />}
          </VideoFinale>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label={video ? 'Enregistrer' : 'Ajouter la vidéo'} enCours={enCours} icone={video ? 'coche' : 'plus'} />
      </form>
      {video && <Supprimer action={supprimerVideo} champs={{ mission_id: m.id, page_id: page.id, id: video.id, retour }} label="Supprimer cette vidéo" />}
    </>
  )
}

// ---------- Le suivi d'une vidéo (maquette validée le 20/12/2026) ----------

function ChampsVideo({ m, page, video, retour }: { m: Mission; page: PageMission; video: Video; retour: string }) {
  return (
    <>
      <input type="hidden" name="mission_id" value={m.id} />
      <input type="hidden" name="page_id" value={page.id} />
      <input type="hidden" name="id" value={video.id} />
      <input type="hidden" name="retour" value={retour} />
    </>
  )
}

function ChampRaison({ valeur }: { valeur?: string }) {
  return (
    <div className="champ">
      <label htmlFor="raison">Raison</label>
      <textarea id="raison" name="raison" className="saisie" rows={3} maxLength={2000} defaultValue={valeur} required />
    </div>
  )
}

// La nouvelle date d'un report ou « Date ouverte » (décidé le 20/12/2026 : cochée, la date n'est pas demandée), la raison, et
// ce que voit le client.
function ChampsReport({ label, valeurs, client }: { label: string; valeurs?: Record<string, string>; client: (ouverte: boolean) => string }) {
  const [ouverte, setOuverte] = useState(valeurs?.ouverte === '1')
  return (
    <>
      <div className="rangee">
        <Champ id="date" label={label} type="date" taille="court" defaultValue={valeurs?.date ?? ''} required={!ouverte} disabled={ouverte} />
        <label className="sv-ouverte">
          <input type="checkbox" name="ouverte" value="1" checked={ouverte} onChange={(e) => setOuverte(e.target.checked)} />
          Date ouverte
        </label>
      </div>
      <ChampRaison valeur={valeurs?.raison} />
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>{client(ouverte)}</span>
      </p>
    </>
  )
}

// Reporter : la nouvelle date (ou « Date ouverte ») et la raison. Elle reste dans son projet.
export function FormReporterVideo({ m, page, video, retour }: { m: Mission; page: PageMission; video: Video; retour: string }) {
  const [etat, action, enCours] = useActionState(reporterVideo, {})
  const v = etat.valeurs
  return (
    <>
      <Titre titre="Reporter la vidéo" sous={video.titre} />
      <form action={action}>
        <ChampsVideo m={m} page={page} video={video} retour={retour} />
        {video.prevue && (
          <p className="remarque">
            <Icone nom="horloge" taille={16} />
            <span>Prévue le {dateFr(video.prevue)}.</span>
          </p>
        )}
        <ChampsReport
          label="Nouvelle date"
          valeurs={v}
          client={(ouverte) => `Elle reste dans le projet ${m.nom}. ${ouverte ? 'Le client la voit sans date.' : 'Le client voit la nouvelle date.'}`}
        />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Reporter" enCours={enCours} icone="horloge" />
      </form>
    </>
  )
}

// Réattribuer : le projet et la page qui la reçoivent, et la raison. Elle reste visible ici, marquée « Réattribuée ».
export type ProjetCible = { id: string; nom: string; pages: { id: string; titre: string }[] }
export function FormReattribuerVideo({ m, page, video, projets, retour }: { m: Mission; page: PageMission; video: Video; projets: ProjetCible[]; retour: string }) {
  const [etat, action, enCours] = useActionState(reattribuerVideo, {})
  const v = etat.valeurs
  const [projet, setProjet] = useState(v?.vers_mission ?? projets[0]?.id ?? '')
  const pages = projets.find((p) => p.id === projet)?.pages ?? []
  if (!projets.length)
    return (
      <>
        <Titre titre="Réattribuer la vidéo" sous={video.titre} />
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Aucun autre projet de ce client n’a de page Stratégie créatives.</span>
        </p>
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Fermer
          </Link>
        </div>
      </>
    )
  return (
    <>
      <Titre titre="Réattribuer la vidéo" sous={video.titre} />
      <form action={action}>
        <ChampsVideo m={m} page={page} video={video} retour={retour} />
        <div className="rangee">
          <div className="champ">
            <label htmlFor="vers_mission">Vers le projet</label>
            <select id="vers_mission" name="vers_mission" className="choix" value={projet} onChange={(e) => setProjet(e.target.value)}>
              {projets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor="vers_page">Dans la page</label>
            <select key={projet} id="vers_page" name="vers_page" className="choix" defaultValue={v?.vers_page ?? pages[0]?.id}>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ChampRaison valeur={v?.raison} />
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Elle reste visible dans le projet {m.nom}, marquée « Réattribuée ». Son journal la suit.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Réattribuer" enCours={enCours} icone="cycle" />
      </form>
    </>
  )
}

// Annuler : la raison est obligatoire. « Garder la vidéo » ferme la fenêtre (proposition 5, validée le 20/12/2026).
export function FormAnnulerVideo({ m, page, video, retour }: { m: Mission; page: PageMission; video: Video; retour: string }) {
  const [etat, action, enCours] = useActionState(annulerVideo, {})
  return (
    <>
      <Titre titre="Annuler la vidéo" sous={video.titre} />
      <form action={action}>
        <ChampsVideo m={m} page={page} video={video} retour={retour} />
        <p className="remarque">
          <Icone nom="alerte" taille={16} />
          <span>Elle reste visible, barrée, et ne compte plus dans les vidéos à livrer. Le client la voit annulée, sans la raison.</span>
        </p>
        <ChampRaison valeur={etat.valeurs?.raison} />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Garder la vidéo
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="croix" />
            Annuler la vidéo
          </button>
        </div>
      </form>
    </>
  )
}

// ---------- Le suivi d'un visuel (maquette validée le 20/12/2026), comme celui d'une vidéo ----------

function ChampsVisuel({ m, page, visuel, retour }: { m: Mission; page: PageMission; visuel: Visuel; retour: string }) {
  return (
    <>
      <input type="hidden" name="mission_id" value={m.id} />
      <input type="hidden" name="page_id" value={page.id} />
      <input type="hidden" name="id" value={visuel.id} />
      <input type="hidden" name="retour" value={retour} />
    </>
  )
}

export function FormReporterVisuel({ m, page, visuel, retour }: { m: Mission; page: PageMission; visuel: Visuel; retour: string }) {
  const [etat, action, enCours] = useActionState(reporterVisuel, {})
  const v = etat.valeurs
  return (
    <>
      <Titre titre="Reporter le visuel" sous={`« ${visuel.texte} »`} />
      <form action={action}>
        <ChampsVisuel m={m} page={page} visuel={visuel} retour={retour} />
        {visuel.date && (
          <p className="remarque">
            <Icone nom="horloge" taille={16} />
            <span>Prévu le {dateFr(visuel.date)}.</span>
          </p>
        )}
        <ChampsReport
          label="Nouvelle date"
          valeurs={v}
          client={(ouverte) => `Il reste dans le projet ${m.nom}. ${ouverte ? 'Le client le voit sans date.' : 'Le client voit la nouvelle date.'}`}
        />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Reporter" enCours={enCours} icone="horloge" />
      </form>
    </>
  )
}

export function FormReattribuerVisuel({ m, page, visuel, projets, retour }: { m: Mission; page: PageMission; visuel: Visuel; projets: ProjetCible[]; retour: string }) {
  const [etat, action, enCours] = useActionState(reattribuerVisuel, {})
  const v = etat.valeurs
  const [projet, setProjet] = useState(v?.vers_mission ?? projets[0]?.id ?? '')
  const pages = projets.find((p) => p.id === projet)?.pages ?? []
  if (!projets.length)
    return (
      <>
        <Titre titre="Réattribuer le visuel" sous={`« ${visuel.texte} »`} />
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Aucun autre projet de ce client n’a de page Design.</span>
        </p>
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Fermer
          </Link>
        </div>
      </>
    )
  return (
    <>
      <Titre titre="Réattribuer le visuel" sous={`« ${visuel.texte} »`} />
      <form action={action}>
        <ChampsVisuel m={m} page={page} visuel={visuel} retour={retour} />
        <div className="rangee">
          <div className="champ">
            <label htmlFor="vers_mission">Vers le projet</label>
            <select id="vers_mission" name="vers_mission" className="choix" value={projet} onChange={(e) => setProjet(e.target.value)}>
              {projets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor="vers_page">Dans la page</label>
            <select key={projet} id="vers_page" name="vers_page" className="choix" defaultValue={v?.vers_page ?? pages[0]?.id}>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ChampRaison valeur={v?.raison} />
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Il reste visible dans le projet {m.nom}, marqué « Réattribué ». Son journal le suit.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Réattribuer" enCours={enCours} icone="cycle" />
      </form>
    </>
  )
}

export function FormAnnulerVisuel({ m, page, visuel, retour }: { m: Mission; page: PageMission; visuel: Visuel; retour: string }) {
  const [etat, action, enCours] = useActionState(annulerVisuel, {})
  return (
    <>
      <Titre titre="Annuler le visuel" sous={`« ${visuel.texte} »`} />
      <form action={action}>
        <ChampsVisuel m={m} page={page} visuel={visuel} retour={retour} />
        <p className="remarque">
          <Icone nom="alerte" taille={16} />
          <span>Il reste visible, barré, et ne compte plus dans les visuels à livrer. Le client le voit annulé, sans la raison.</span>
        </p>
        <ChampRaison valeur={etat.valeurs?.raison} />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Garder le visuel
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="croix" />
            Annuler le visuel
          </button>
        </div>
      </form>
    </>
  )
}

// ---------- Le suivi d'une page entière (maquette validée le 20/12/2026) ----------

function ChampsPage({ m, page, retour }: { m: Mission; page: PageMission; retour: string }) {
  return (
    <>
      <input type="hidden" name="mission_id" value={m.id} />
      <input type="hidden" name="page_id" value={page.id} />
      <input type="hidden" name="retour" value={retour} />
    </>
  )
}

// Reporter une page : la nouvelle échéance et la raison.
export function FormReporterPage({ m, page, retour }: { m: Mission; page: PageMission; retour: string }) {
  const [etat, action, enCours] = useActionState(reporterPage, {})
  const v = etat.valeurs
  return (
    <>
      <Titre titre="Reporter la page" sous={page.titre} />
      <form action={action}>
        <ChampsPage m={m} page={page} retour={retour} />
        {page.echeance && (
          <p className="remarque">
            <Icone nom="horloge" taille={16} />
            <span>Échéance le {dateFr(page.echeance)}.</span>
          </p>
        )}
        <ChampsReport
          label="Nouvelle échéance"
          valeurs={v}
          client={(ouverte) => `Elle reste dans le projet ${m.nom}. ${ouverte ? 'Le client la voit sans échéance.' : 'Le client voit la nouvelle échéance.'}`}
        />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Reporter" enCours={enCours} icone="horloge" />
      </form>
    </>
  )
}

// Réattribuer une page : le projet qui la reçoit, et la raison. Elle y passe avec ses tâches et son journal.
export function FormReattribuerPage({ m, page, projets, retour }: { m: Mission; page: PageMission; projets: { id: string; nom: string }[]; retour: string }) {
  const [etat, action, enCours] = useActionState(reattribuerPage, {})
  const v = etat.valeurs
  if (!projets.length)
    return (
      <>
        <Titre titre="Réattribuer la page" sous={page.titre} />
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Ce client n’a pas d’autre projet.</span>
        </p>
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Fermer
          </Link>
        </div>
      </>
    )
  return (
    <>
      <Titre titre="Réattribuer la page" sous={page.titre} />
      <form action={action}>
        <ChampsPage m={m} page={page} retour={retour} />
        <div className="rangee">
          <div className="champ">
            <label htmlFor="vers_mission">Vers le projet</label>
            <select id="vers_mission" name="vers_mission" className="choix" defaultValue={v?.vers_mission ?? projets[0].id}>
              {projets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ChampRaison valeur={v?.raison} />
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Elle part avec ses tâches et son journal. Une trace reste dans le projet {m.nom}, marquée « Réattribuée ».</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Réattribuer" enCours={enCours} icone="cycle" />
      </form>
    </>
  )
}

// Annuler une page : la raison est obligatoire. « Garder la page » ferme la fenêtre, comme pour une vidéo.
export function FormAnnulerPage({ m, page, retour }: { m: Mission; page: PageMission; retour: string }) {
  const [etat, action, enCours] = useActionState(annulerPage, {})
  return (
    <>
      <Titre titre="Annuler la page" sous={page.titre} />
      <form action={action}>
        <ChampsPage m={m} page={page} retour={retour} />
        <p className="remarque">
          <Icone nom="alerte" taille={16} />
          <span>Elle reste visible, barrée. Le client la voit annulée, sans la raison.</span>
        </p>
        <ChampRaison valeur={etat.valeurs?.raison} />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Garder la page
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="croix" />
            Annuler la page
          </button>
        </div>
      </form>
    </>
  )
}

// Les pubs d'une vidéo, parmi celles des campagnes du budget du projet.
// Le début d'un texte de visuel, coupé à un mot, pour le sous-titre d'une fenêtre.
const debut = (texte: string, n = 56) => {
  if (texte.length <= n + 4) return texte
  const coupe = texte.slice(0, n)
  const espace = coupe.lastIndexOf(' ')
  return `${(espace > 20 ? coupe.slice(0, espace) : coupe).trimEnd()} …`
}

// La vignette d'une pub dans « Lier ses pubs » (proposition 12, validée le 22/12/2026) : son image ou sa vidéo, lue chez Meta.
function MiniPub({ genre, vignette }: { genre: 'video' | 'image' | ''; vignette: string }) {
  const [cassee, setCassee] = useState(false)
  return (
    <span className={`pub-vignette ${genre}`} aria-hidden="true">
      {vignette && !cassee ? (
        // Vignette servie par Meta : pas par l'optimiseur d'images.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={vignette} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setCassee(true)} />
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="9" cy="9" r="1.6" />
          <path d="M21 15l-4.5-4.5L7 21" />
        </svg>
      )}
      {genre === 'video' && (
        <span className="pub-lecture">
          <svg width="8" height="8" viewBox="0 0 10 10">
            <path d="M3 2l5 3-5 3z" fill="currentColor" />
          </svg>
        </span>
      )}
    </span>
  )
}

// Les pubs qui diffusent une vidéo ou un visuel (maquette validée le 22/12/2026), parmi celles du budget du projet.
// « aucune » : le budget n'a aucune pub (sinon, aucune du genre de l'élément).
export type ElementPubs = { quoi: 'video' | 'visuel'; id: string; nom: string; pubs: string[] }
export function FormLierPubs({ m, page, element, pubs, aucune, retour }: { m: Mission; page: PageMission; element: ElementPubs; pubs: { id: string; nom: string; campagne: string; genre: 'video' | 'image' | ''; vignette: string }[]; aucune: boolean; retour: string }) {
  const [etat, action, enCours] = useActionState(lierPubs, {})
  const visuel = element.quoi === 'visuel'
  return (
    <>
      <Titre
        titre={visuel ? 'Pubs du visuel' : 'Pubs de la vidéo'}
        sous={visuel ? `« ${debut(element.nom)} » : les pubs qui le diffusent` : `${element.nom} : les pubs qui la diffusent`}
      />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="quoi" value={element.quoi} />
        <input type="hidden" name="id" value={element.id} />
        <input type="hidden" name="retour" value={retour} />
        {pubs.length === 0 ? (
          <p className="sous">Aucune pub {aucune ? '' : visuel ? 'image ' : 'vidéo '}dans les campagnes du budget de ce projet pour l’instant.</p>
        ) : (
          <div className="pj-pubs">
            {pubs.map((p) => (
              <label key={p.id} className="case">
                <input type="checkbox" name="pubs" value={p.id} defaultChecked={element.pubs.includes(p.id)} />
                <MiniPub genre={p.genre} vignette={p.vignette} />
                <span className="deux-lignes">
                  <span className="fort">{p.nom}</span>
                  <span className="petit">{p.campagne}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Enregistrer" enCours={enCours} />
      </form>
    </>
  )
}

// ---------- Design : un visuel ----------

// Ce qui suit un visuel dans sa fenêtre : ses actions de suivi, son journal et un commentaire.
export type SuiviVisuel = { journal: EntreeJournal[]; reporter: string; reattribuer: string; annuler: string }
function CommenterVisuel({ m, page, visuel }: { m: Mission; page: PageMission; visuel: Visuel }) {
  const [etat, action, enCours] = useActionState(commenterVisuel, {})
  return (
    <form action={action} className="pile" style={{ gap: 8 }}>
      <input type="hidden" name="mission_id" value={m.id} />
      <input type="hidden" name="page_id" value={page.id} />
      <input type="hidden" name="id" value={visuel.id} />
      <div className="sv-commenter">
        <textarea name="texte" className="saisie basse" rows={2} maxLength={2000} aria-label="Commentaire" placeholder="Ajouter un commentaire" required />
        <button type="submit" className={classeBouton()} disabled={enCours}>
          <Icone nom="plus" taille={16} />
          Ajouter
        </button>
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
    </form>
  )
}
function BlocSuiviVisuel({ m, page, visuel, suivi }: { m: Mission; page: PageMission; visuel: Visuel; suivi: SuiviVisuel }) {
  const aSuivre = !visuel.suivi && visuel.statut !== 'livre'
  return (
    <div className="pile" style={{ gap: 12 }}>
      <h2 style={{ fontSize: 17 }}>Suivi du visuel</h2>
      {aSuivre && (
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Link className={classeBouton('secondaire', 'petit')} href={suivi.reporter} scroll={false}>
            <Icone nom="horloge" taille={15} />
            Reporter
          </Link>
          <Link className={classeBouton('secondaire', 'petit')} href={suivi.reattribuer} scroll={false}>
            <Icone nom="cycle" taille={15} />
            Réattribuer
          </Link>
          <Link className={classeBouton('secondaire', 'petit')} href={suivi.annuler} scroll={false}>
            <Icone nom="croix" taille={15} />
            Annuler le visuel
          </Link>
        </div>
      )}
      <CommenterVisuel m={m} page={page} visuel={visuel} />
      {suivi.journal.length > 0 ? <ListeJournal entrees={suivi.journal} sujet="visuel" /> : <p className="sous">Rien dans le journal pour l’instant.</p>}
    </div>
  )
}

export function FormVisuel({ m, page, visuel, retour, suivi, pubs, fichiers }: { m: Mission; page: PageMission; visuel: Visuel | null; retour: string; suivi?: SuiviVisuel; pubs?: ReactNode; fichiers?: ReactNode }) {
  const [etat, action, enCours] = useActionState(enregistrerVisuel, {})
  const v = etat.valeurs
  return (
    <>
      <Titre titre={visuel ? 'Modifier le visuel' : 'Ajouter un visuel'} sous={`${m.nom} : ${page.titre}`} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="retour" value={retour} />
        {visuel && <input type="hidden" name="id" value={visuel.id} />}
        <div className="rangee">
          <Champ id="texte" label="Texte sur le visuel" taille="plein" defaultValue={v?.texte ?? visuel?.texte} maxLength={300} required />
        </div>
        <div className="rangee en-ligne">
          <Champ id="date" label="Date de publication" type="date" taille="court" defaultValue={v?.date ?? visuel?.date ?? ''} />
          <div className="champ">
            <label htmlFor="format">Format</label>
            <select id="format" name="format" className="choix" defaultValue={v?.format ?? visuel?.format ?? FORMATS_VISUEL[0]}>
              {FORMATS_VISUEL.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor="statut">Statut</label>
            {/* La clé remet le menu à jour quand une action de la fenêtre change le statut (« Retirer » le dernier fichier déposé). */}
            <select key={visuel?.statut ?? ''} id="statut" name="statut" className="choix" defaultValue={v?.statut ?? visuel?.statut ?? 'afaire'}>
              {STATUTS_VISUEL.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label={visuel ? 'Enregistrer' : 'Ajouter le visuel'} enCours={enCours} icone={visuel ? 'coche' : 'plus'} />
      </form>
      {visuel && fichiers}
      {visuel && pubs}
      {visuel && suivi && <BlocSuiviVisuel m={m} page={page} visuel={visuel} suivi={suivi} />}
      {visuel && <Supprimer action={supprimerVisuel} champs={{ mission_id: m.id, page_id: page.id, id: visuel.id, retour }} label="Supprimer ce visuel" />}
    </>
  )
}

// ---------- Dépôt du designer : valider, ou demander une retouche (maquette validée le 22/12/2026) ----------

// Sous le statut « À valider » d'un visuel, dans le tableau Design.
export function ValiderVisuel({ m, page, visuel, retouche }: { m: Mission; page: PageMission; visuel: Visuel; retouche: string }) {
  const [etat, action, enCours] = useActionState(validerVisuel, {})
  return (
    <>
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="id" value={visuel.id} />
        <button type="submit" className={classeBouton('principal', 'petit')} disabled={enCours}>
          <Icone nom="coche" taille={15} />
          Valider
        </button>
      </form>
      <Link className={classeBouton('secondaire', 'petit')} href={retouche} scroll={false}>
        <Icone nom="cycle" taille={15} />
        Demander une retouche
      </Link>
      {etat.erreur && (
        <span className="sous petit" role="alert">
          {etat.erreur}
        </span>
      )}
    </>
  )
}

// Retirer un fichier déposé (corbeille du Drive), après « Sûr ? ».
export function RetirerFichier({ m, page, visuel, fichier }: { m: Mission; page: PageMission; visuel: Visuel; fichier: string }) {
  const [etat, action, enCours] = useActionState(retirerFichierVisuel, {})
  const [sur, setSur] = useState(false)
  return (
    <form action={action} className="pile" style={{ gap: 4, alignItems: 'flex-end' }}>
      <input type="hidden" name="mission_id" value={m.id} />
      <input type="hidden" name="page_id" value={page.id} />
      <input type="hidden" name="id" value={visuel.id} />
      <input type="hidden" name="fichier" value={fichier} />
      {sur ? (
        <span className="ligne" style={{ gap: 6 }}>
          <button type="submit" className={classeBouton('secondaire', 'petit')} disabled={enCours}>
            <Icone nom="corbeille" taille={15} />
            Oui, retirer
          </button>
          <button type="button" className={classeBouton('nu', 'petit')} onClick={() => setSur(false)}>
            Non
          </button>
        </span>
      ) : (
        <button type="button" className={classeBouton('nu', 'petit')} onClick={() => setSur(true)}>
          <Icone nom="corbeille" taille={15} />
          Retirer
        </button>
      )}
      {etat.erreur && (
        <span className="sous petit" role="alert">
          {etat.erreur}
        </span>
      )}
    </form>
  )
}

// Ce qu'il faut reprendre : le designer le lit sur son lien et dépose de nouveaux fichiers.
export function FormRetouche({ m, page, visuel, retour }: { m: Mission; page: PageMission; visuel: Visuel; retour: string }) {
  const [etat, action, enCours] = useActionState(demanderRetouche, {})
  return (
    <>
      <Titre titre="Demander une retouche" sous={`« ${debut(visuel.texte)} »`} />
      <form action={action}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="id" value={visuel.id} />
        <input type="hidden" name="retour" value={retour} />
        <div className="champ">
          <label htmlFor="retouche">Ce qu’il faut reprendre</label>
          <textarea id="retouche" name="retouche" className="saisie" rows={4} maxLength={1000} defaultValue={etat.valeurs?.retouche ?? ''} required />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label="Demander la retouche" enCours={enCours} icone="cycle" />
      </form>
    </>
  )
}

// ---------- Notes internes ----------

// Enregistrées en quittant la zone. Jamais côté client.
export function NotesInternes({ missionId, pageId, notes }: { missionId: string; pageId: string; notes: string }) {
  const [etat, setEtat] = useState<'' | 'envoi' | 'ok' | 'erreur'>('')
  const dernier = useRef(notes)
  const enregistrer = async (texte: string) => {
    if (texte === dernier.current) return
    setEtat('envoi')
    const r = await enregistrerNotes(missionId, pageId, texte)
    if (r.ok) dernier.current = texte
    setEtat(r.ok ? 'ok' : 'erreur')
  }
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2 className="ligne" style={{ gap: 8 }}>
          <Icone nom="cadenas" taille={17} />
          Notes internes
        </h2>
        <span className="pj-compte" aria-live="polite">
          {etat === 'envoi' ? 'Enregistrement…' : etat === 'ok' ? 'Enregistré' : etat === 'erreur' ? 'Pas enregistré, réessaie' : ''}
        </span>
      </div>
      <textarea className="saisie pj-notes" rows={3} maxLength={4000} aria-label="Notes internes" defaultValue={notes} placeholder="Ce que le client ne voit pas." onBlur={(e) => enregistrer(e.target.value)} />
    </section>
  )
}

// ---------- Publications (maquette validée le 22/12/2026) ----------

// Les filtres de la page : une plateforme, un statut.
export function FiltresPublications({ adresse, pf, st, plateformes, statuts }: { adresse: string; pf: string; st: string; plateformes: [string, string][]; statuts: [string, string][] }) {
  const router = useRouter()
  const aller = (p: string, s: string) => router.push(`${adresse}${p ? `&pf=${p}` : ''}${s ? `&st=${s}` : ''}`, { scroll: false })
  return (
    <>
      <select className="choix" aria-label="Plateforme" value={pf} onChange={(e) => aller(e.target.value, st)}>
        <option value="">Toutes les plateformes</option>
        {plateformes.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      <select className="choix" aria-label="Statut" value={st} onChange={(e) => aller(pf, e.target.value)}>
        <option value="">Tous les statuts</option>
        {statuts.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
    </>
  )
}

// Un contenu du projet qu'on peut publier : « video:<page>:<id> » ou « visuel:<page>:<id> ».
export type ContenuChoix = { valeur: string; titre: string; sous: string; genre: 'video' | 'visuel'; format?: string; prevue?: string | null; vignette?: string }

function CarteContenu({ c, changer }: { c: ContenuChoix; changer: () => void }) {
  return (
    <div className="pu-contenu">
      <span className="pu-vignette" style={c.vignette ? { backgroundImage: `url("${c.vignette}")` } : undefined} aria-hidden="true">
        {c.vignette ? null : c.genre === 'video' ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5.5v13l10.5-6.5z" />
          </svg>
        ) : (
          <Icone nom="image" taille={18} />
        )}
      </span>
      <span className="deux-lignes" style={{ flex: 1, minWidth: 0 }}>
        <span className="fort">{c.titre}</span>
        <span className="petit">{c.sous}</span>
      </span>
      <button type="button" className="lien-rouge" onClick={changer}>
        Changer
      </button>
    </div>
  )
}

// Ce que Rubis vérifie avant un envoi automatique (maquette validée le 31/12/2026). Tout est prêt : une seule ligne, avec
// où ça part et quel fichier. Sinon : seulement ce qui manque, chacun avec son lien.
function Verifications({ manque, pret }: { manque: Verif[]; pret: string }) {
  const lignes: Verif[] = manque.length ? manque : [{ cle: 'pret', ok: true, quoi: 'Prêt à partir', detail: pret }]
  return (
    <ul className="pj-depot-liste pu-verif">
      {lignes.map((x) => (
        <li key={x.cle}>
          <span className={`pu-etat ${x.ok ? 'ok' : 'non'}`}>
            <Icone nom={x.ok ? 'coche' : 'alerte'} taille={16} />
          </span>
          <span className="deux-lignes" style={{ flex: 1, minWidth: 0 }}>
            <span className="fort">{x.quoi}</span>
            <span className="petit">{x.detail}</span>
          </span>
          {x.action &&
            (x.action.dehors ? (
              <a className="lien-rouge" href={x.action.href}>
                {x.action.label}
              </a>
            ) : (
              <Link className="lien-rouge" href={x.action.href} scroll={false}>
                {x.action.label}
              </Link>
            ))}
        </li>
      ))}
    </ul>
  )
}

type SaisiePublication = SaisieEnvoi & { diffusion: 'organique' | 'pub'; envoi: EnvoiPublication }

// Une publication : son contenu, organique ou pub, où, le format, quand, son envoi (automatique ou à la main), la légende,
// les hashtags, le lien ou le bouton, le statut et le lien du post ; puis son suivi.
export function FormPublication({
  m,
  page,
  publication,
  contenus,
  contenu,
  retour,
  journal,
  pubs,
  envoi,
  haut,
}: {
  m: Mission
  page: PageMission
  publication: Publication | null
  contenus: ContenuChoix[]
  contenu: string
  retour: string
  journal: EntreeJournal[]
  pubs?: ReactNode
  // L'envoi automatique : ce qu'il faut pour le vérifier, et le choix proposé à une nouvelle publication.
  envoi: { ctx: ContexteEnvoi; defaut: EnvoiPublication }
  // Au-dessus du formulaire : ce qui s'est passé à l'envoi (un échec, avec « Réessayer » et « Passer à la main »).
  haut?: ReactNode
}) {
  const [etat, action, enCours] = useActionState(enregistrerPublication, {})
  const v = etat.valeurs
  const [choisi, setChoisi] = useState(v?.contenu ?? contenu)
  const [changer, setChanger] = useState(!contenu)
  const carte = contenus.find((c) => c.valeur === choisi)
  // Une nouvelle publication prend le format et la date prévus de son contenu.
  const neuf = publication ? undefined : contenus.find((c) => c.valeur === contenu)
  const choixFormat = useRef<HTMLSelectElement>(null)
  const choisir = (valeur: string) => {
    setChoisi(valeur)
    const format = contenus.find((c) => c.valeur === valeur)?.format
    if (!publication && format && choixFormat.current) choixFormat.current.value = format
  }
  const plateformes = v ? (v.plateformes ?? '').split(',') : (publication?.plateformes ?? [])
  // Ce qui est saisi, relu à chaque changement : les vérifications de l'envoi suivent la saisie.
  const formulaire = useRef<HTMLFormElement>(null)
  const depart: SaisiePublication = {
    contenu: v?.contenu ?? contenu,
    diffusion: (v?.diffusion ?? publication?.diffusion) === 'pub' ? 'pub' : 'organique',
    plateformes: PLATEFORMES.map(([k]) => k).filter((k) => plateformes.includes(k)),
    format: v?.format ?? publication?.format ?? neuf?.format ?? FORMATS_PUBLICATION[0],
    date: (v?.date ?? publication?.date ?? neuf?.prevue) || null,
    heure: v?.heure ?? publication?.heure ?? '',
    legende: v?.legende ?? publication?.legende ?? '',
    hashtags: v?.hashtags ?? publication?.hashtags ?? '',
    lien: v?.lien ?? publication?.lien ?? '',
    page_meta: v?.page_meta ?? publication?.page_meta ?? '',
    envoi: (v?.envoi ?? publication?.envoi ?? envoi.defaut) === 'auto' ? 'auto' : 'main',
  }
  const [saisie, setSaisie] = useState(depart)
  const relire = () => {
    if (!formulaire.current) return
    const f = new FormData(formulaire.current)
    const t = (k: string) => String(f.get(k) ?? '')
    setSaisie({
      contenu: t('contenu'),
      diffusion: t('diffusion') === 'pub' ? 'pub' : 'organique',
      plateformes: PLATEFORMES.map(([k]) => k).filter((k) => f.getAll('plateformes').includes(k)) as Plateforme[],
      format: t('format'),
      date: t('date') || null,
      heure: t('heure'),
      legende: t('legende'),
      hashtags: t('hashtags'),
      lien: t('lien'),
      page_meta: t('page_meta'),
      // Une pub ne montre pas le choix de l'envoi : il reste ce qu'il était.
      envoi: f.has('envoi') ? (t('envoi') === 'auto' ? 'auto' : 'main') : saisie.envoi,
    })
  }
  const auto = saisie.diffusion === 'organique' && saisie.envoi === 'auto'
  const verif = useMemo(() => verifierEnvoi(envoi.ctx, saisie), [envoi.ctx, saisie])
  return (
    <>
      <Titre titre="Publication" sous={m.nom} />
      {haut}
      <form ref={formulaire} action={action} onChange={relire} className="pile" style={{ gap: 16 }}>
        <input type="hidden" name="mission_id" value={m.id} />
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="retour" value={retour} />
        {publication && <input type="hidden" name="id" value={publication.id} />}
        <div className="champ">
          <label htmlFor="contenu">Contenu</label>
          {carte && !changer ? (
            <>
              <input type="hidden" name="contenu" value={choisi} />
              <CarteContenu c={carte} changer={() => setChanger(true)} />
            </>
          ) : (
            <select id="contenu" name="contenu" className="choix" value={choisi} onChange={(e) => choisir(e.target.value)}>
              <option value="">Sans contenu du projet</option>
              {(['video', 'visuel'] as const).map((g) =>
                contenus.some((c) => c.genre === g) ? (
                  <optgroup key={g} label={g === 'video' ? 'Vidéos' : 'Visuels'}>
                    {contenus
                      .filter((c) => c.genre === g)
                      .map((c) => (
                        <option key={c.valeur} value={c.valeur}>
                          {c.titre}
                        </option>
                      ))}
                  </optgroup>
                ) : null,
              )}
            </select>
          )}
        </div>
        <Segment
          nom="diffusion"
          label="Diffusion"
          options={[
            ['organique', 'Organique'],
            ['pub', 'Pub'],
          ]}
          valeur={v?.diffusion ?? publication?.diffusion ?? 'organique'}
        />
        <fieldset className="champ">
          <legend>Où</legend>
          <div className="pu-plateformes">
            {PLATEFORMES.map(([k, l]) => (
              <label key={k} className="pu-plateforme">
                <input type="checkbox" name="plateformes" value={k} defaultChecked={plateformes.includes(k)} />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="rangee en-ligne">
          <div className="champ">
            <label htmlFor="format">Format</label>
            <select id="format" name="format" ref={choixFormat} className="choix" defaultValue={depart.format}>
              {FORMATS_PUBLICATION.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <Champ id="date" label="Date" type="date" taille="court" defaultValue={depart.date ?? ''} />
          <Champ id="heure" label="Heure" type="time" taille="court" defaultValue={v?.heure ?? publication?.heure ?? ''} />
        </div>
        {/* L'envoi (maquette validée le 31/12/2026) : automatique, Rubis publie à la date et à l'heure ; à la main, le
            community manager. Une pub en dark post ne part pas d'ici. */}
        {saisie.diffusion === 'organique' && (
          <Segment
            nom="envoi"
            label="Envoi"
            options={[
              ['auto', 'Automatique'],
              ['main', 'À la main'],
            ]}
            valeur={saisie.envoi}
          />
        )}
        {auto && envoi.ctx.pages.length > 1 && (
          <div className="champ">
            <label htmlFor="page_meta">Page Facebook</label>
            <select id="page_meta" name="page_meta" className="choix" defaultValue={pageDeLEnvoi(envoi.ctx.pages, depart.page_meta)?.id ?? ''}>
              <option value="">Choisir la page</option>
              {envoi.ctx.pages.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nom || x.id}
                </option>
              ))}
            </select>
          </div>
        )}
        {/* Rien tant que rien n'est choisi : une fenêtre vide ne commence pas par une liste de reproches. */}
        {auto && (saisie.contenu || saisie.plateformes.length > 0) && <Verifications manque={verif.manque} pret={verif.pret} />}
        <div className="champ">
          <label htmlFor="legende">Légende</label>
          <textarea id="legende" name="legende" className="saisie" rows={8} maxLength={5000} defaultValue={v?.legende ?? publication?.legende ?? ''} />
        </div>
        <Champ id="hashtags" label="Hashtags" placeholder="Ajouter des hashtags" maxLength={500} defaultValue={v?.hashtags ?? publication?.hashtags ?? ''} />
        <Champ id="lien" label="Lien ou bouton" maxLength={300} defaultValue={v?.lien ?? publication?.lien ?? ''} />
        <div className="rangee en-ligne">
          <div className="champ">
            <label htmlFor="statut">Statut</label>
            <select id="statut" name="statut" className="choix" defaultValue={v?.statut ?? publication?.statut ?? 'prete'}>
              {STATUTS_PUBLICATION.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <Champ id="lien_post" label="Lien du post" placeholder={auto ? 'Rempli par Rubis à la publication' : 'Collé par le community manager'} maxLength={500} defaultValue={v?.lien_post ?? publication?.lien_post ?? ''} />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={retour} label={publication ? 'Enregistrer' : 'Ajouter la publication'} enCours={enCours} icone={publication ? 'coche' : 'plus'} />
      </form>
      {publication && pubs}
      {publication && (
        <div className="pile" style={{ gap: 10 }}>
          <h2 style={{ fontSize: 17 }}>Suivi de la publication</h2>
          {journal.length > 0 ? <ListeJournal entrees={journal} sujet="publication" /> : <p className="sous">Rien dans le journal pour l’instant.</p>}
        </div>
      )}
      {publication && <Supprimer action={supprimerPublication} champs={{ mission_id: m.id, page_id: page.id, id: publication.id, retour }} label="Supprimer cette publication" />}
    </>
  )
}

// ---------- Filtre du planning : un client ----------

export function ChoixClient({ clients, valeur }: { clients: [string, string][]; valeur: string }) {
  const router = useRouter()
  return (
    <select className="choix" style={{ width: 260 }} aria-label="Client" value={valeur} onChange={(e) => router.push(e.target.value ? `/planning?client=${e.target.value}` : '/planning', { scroll: false })}>
      <option value="">Tous les clients</option>
      {clients.map(([id, nom]) => (
        <option key={id} value={id}>
          {nom}
        </option>
      ))}
    </select>
  )
}
