// Le planning des projets d'un groupe (maquettes validées le 31/12/2026). Il se remplit tout seul : chaque tâche, vidéo,
// visuel, publication, page avec une échéance et campagne d'un projet devient un élément, avec sa date, où il est, qui doit
// agir et son état. Rien n'est ressaisi : tout se lit dans le projet.
// Ce fichier n'importe rien du serveur : il ne fait que ranger ce qu'on lui donne.
import type { NomIcone } from '@/components/ui'
import { manqueCampagne } from './ads'
import { ajouterJours, joursEntre } from './calculs'
import {
  enRetard,
  etiquette,
  jourMois,
  libelleStatutPublication,
  libelleStatutVideo,
  libelleStatutVisuel,
  nomPlateforme,
  pageReportee,
  videoReportee,
  visuelReporte,
  type GenreEtiquette,
  type Mission,
  type PageMission,
  type Tache,
} from './missions'
import type { Campagne } from './types'

export type GenreElement = 'tache' | 'video' | 'visuel' | 'publication' | 'page' | 'campagne'
export const GENRES_ELEMENT: GenreElement[] = ['tache', 'video', 'visuel', 'publication', 'page', 'campagne']
export const TYPES_ELEMENT: Record<GenreElement, { nom: string; pluriel: string; icone: NomIcone }> = {
  tache: { nom: 'Tâche', pluriel: 'Tâches', icone: 'coche' },
  video: { nom: 'Vidéo', pluriel: 'Vidéos', icone: 'bulle' },
  visuel: { nom: 'Visuel', pluriel: 'Visuels', icone: 'image' },
  publication: { nom: 'Publication', pluriel: 'Publications', icone: 'calendrier' },
  page: { nom: 'Page', pluriel: 'Pages', icone: 'devis' },
  campagne: { nom: 'Campagne', pluriel: 'Campagnes', icone: 'megaphone' },
}

export type EtatElement = { genre: GenreEtiquette; icone: NomIcone; label: string }
export type ElementPlanning = {
  cle: string
  genre: GenreElement
  titre: string
  date: string | null
  heure: string
  mission_id: string
  projet: string
  // Sa page dans le projet ; vide pour une page elle-même.
  page: string
  client_id: string
  societe: string
  // Qui doit agir : « Client », « Designer », « Community manager ». Vide : c'est moi.
  qui: string
  etat: EtatElement
  sous: string
  // Fait : il ne reste rien à faire dessus. En retard : sa date est passée. En attente : il attend le client.
  fait: boolean
  retard: boolean
  attente: boolean
  // La fenêtre qui l'ouvre.
  href: string
}

export type ProjetDuPlanning = Mission & {
  societe: string
  pages: PageMission[]
  taches: Tache[]
  campagnes: (Campagne & { budget_ouvert: boolean; client_id: string })[]
}

const depuisCombien = (date: string, jour: string) => {
  const n = joursEntre(date, jour)
  return `de ${n} ${n > 1 ? 'jours' : 'jour'}`
}
const EN_RETARD: EtatElement = { genre: 'alerte', icone: 'alerte', label: 'En retard' }
const minuscule = (phrase: string) => (phrase ? phrase[0].toLowerCase() + phrase.slice(1).replace(/\.$/, '') : '')

// Tous les éléments d'un projet. « retour » : l'adresse du planning, où chaque fenêtre revient.
export function elementsDuProjet(p: ProjetDuPlanning, jour: string, retour: string): ElementPlanning[] {
  const base = `/clients/${p.client_id}/projets/${p.id}`
  const depuis = `depuis=${encodeURIComponent(retour)}`
  const commun = { mission_id: p.id, projet: p.nom, client_id: p.client_id, societe: p.societe, heure: '', qui: '', sous: '', retard: false, attente: false }
  const titrePage = new Map(p.pages.map((x) => [x.id, x.titre]))
  const elements: ElementPlanning[] = []

  for (const t of p.taches) {
    const retard = enRetard(t, jour)
    elements.push({
      ...commun,
      cle: `tache-${t.id}`,
      genre: 'tache',
      titre: t.titre,
      date: t.date,
      page: t.page_id ? (titrePage.get(t.page_id) ?? 'Brief') : 'Brief',
      qui: t.responsable === 'client' ? 'Client' : '',
      etat: etiquette(t, jour),
      sous: retard ? depuisCombien(t.date, jour) : '',
      fait: t.etat === 'fait',
      retard,
      attente: t.etat === 'attente',
      href: `${base}/tache?id=${t.id}&${depuis}`,
    })
  }

  for (const page of p.pages) {
    if (page.suivi) continue

    for (const v of page.videos) {
      if (v.suivi) continue
      const fait = v.statut === 'publiee'
      const retard = !fait && Boolean(v.prevue && v.prevue < jour)
      const reportee = videoReportee(v)
      const etat: EtatElement = fait
        ? { genre: 'ok', icone: 'coche', label: libelleStatutVideo(v.statut) }
        : retard
          ? EN_RETARD
          : reportee
            ? { genre: 'attention', icone: 'horloge', label: v.prevue ? 'Reportée' : 'Reportée, date ouverte' }
            : { genre: 'discret', icone: v.statut === 'prete' ? 'coche' : 'crayon', label: libelleStatutVideo(v.statut) }
      elements.push({
        ...commun,
        cle: `video-${page.id}-${v.id}`,
        genre: 'video',
        titre: v.titre || 'Vidéo',
        date: fait ? (v.publiee_le ?? v.prevue) : v.prevue,
        page: page.titre,
        etat,
        sous: fait ? '' : retard ? depuisCombien(v.prevue as string, jour) : reportee && v.prevue_depart ? `prévue au départ le ${jourMois(v.prevue_depart)}` : v.statut === 'prete' && !v.prevue ? 'à planifier' : '',
        fait,
        retard,
        href: `${base}/video?page=${page.id}&id=${v.id}&${depuis}`,
      })
    }

    page.visuels.forEach((v, i) => {
      if (v.suivi) return
      const fait = v.statut === 'livre'
      const attente = v.statut === 'attente'
      // En retard : le travail du designer (à faire, retouche) dont la date est passée. À valider, c'est à moi de regarder.
      const retard = (v.statut === 'afaire' || v.statut === 'retouche') && Boolean(v.date && v.date < jour)
      const etat: EtatElement = retard
        ? EN_RETARD
        : fait
          ? { genre: 'ok', icone: 'coche', label: libelleStatutVisuel(v.statut) }
          : v.statut === 'retouche'
            ? { genre: 'attention', icone: 'crayon', label: libelleStatutVisuel(v.statut) }
            : v.statut === 'afaire'
              ? { genre: 'discret', icone: 'horloge', label: libelleStatutVisuel(v.statut) }
              : { genre: 'attention', icone: 'horloge', label: libelleStatutVisuel(v.statut) }
      elements.push({
        ...commun,
        cle: `visuel-${page.id}-${v.id}`,
        genre: 'visuel',
        titre: `Visuel ${i + 1}${v.format ? `, ${v.format.toLowerCase()}` : ''}`,
        date: v.date,
        page: page.titre,
        qui: v.statut === 'afaire' || v.statut === 'retouche' ? 'Designer' : attente ? 'Client' : '',
        etat,
        sous: fait ? '' : retard ? depuisCombien(v.date as string, jour) : v.statut === 'avalider' ? 'déposé par le designer' : visuelReporte(v) && v.date_depart ? `prévu au départ le ${jourMois(v.date_depart)}` : '',
        fait,
        retard,
        attente,
        href: `${base}/visuel?page=${page.id}&id=${v.id}&${depuis}`,
      })
    })

    for (const pub of page.publications) {
      const fait = pub.statut === 'publiee'
      const retard = !fait && Boolean(pub.date && pub.date < jour)
      // Son titre : celui de la vidéo ou du visuel qu'elle publie.
      const contenu = pub.contenu ? p.pages.find((x) => x.id === pub.contenu?.page) : undefined
      const video = pub.contenu?.genre === 'video' ? contenu?.videos.find((x) => x.id === pub.contenu?.id) : undefined
      const rangVisuel = pub.contenu?.genre === 'visuel' ? (contenu?.visuels.findIndex((x) => x.id === pub.contenu?.id) ?? -1) : -1
      elements.push({
        ...commun,
        cle: `publication-${page.id}-${pub.id}`,
        genre: 'publication',
        titre: video?.titre || (rangVisuel >= 0 ? `Visuel ${rangVisuel + 1}` : pub.format || 'Publication'),
        date: fait ? (pub.publiee_le ?? pub.date) : pub.date,
        heure: pub.heure,
        page: page.titre,
        // Automatique (31/12/2026) : Rubis la publie, elle n'attend pas le community manager.
        qui: !fait && pub.diffusion === 'organique' && pub.envoi !== 'auto' ? 'Community manager' : '',
        etat: fait
          ? { genre: 'ok', icone: 'coche', label: libelleStatutPublication(pub.statut) }
          : retard
            ? EN_RETARD
            : pub.statut === 'programmee'
              ? { genre: 'neutre', icone: 'horloge', label: libelleStatutPublication(pub.statut) }
              : { genre: 'discret', icone: 'coche', label: libelleStatutPublication(pub.statut) },
        sous: pub.plateformes.map(nomPlateforme).join(', '),
        fait,
        retard,
        href: `${base}/publication?page=${page.id}&id=${pub.id}&${depuis}`,
      })
    }

    if (page.echeance) {
      const fait = Boolean(page.publiee_le)
      const retard = !fait && page.echeance < jour
      elements.push({
        ...commun,
        cle: `page-${page.id}`,
        genre: 'page',
        titre: page.titre,
        date: page.echeance,
        page: '',
        etat: fait ? { genre: 'ok', icone: 'coche', label: 'Publiée' } : retard ? EN_RETARD : { genre: 'discret', icone: 'crayon', label: 'Brouillon' },
        sous: fait ? '' : retard ? depuisCombien(page.echeance, jour) : pageReportee(page) && page.echeance_depart ? `prévue au départ le ${jourMois(page.echeance_depart)}` : 'à publier au client',
        fait,
        retard,
        href: `${base}/brief-page?page=${page.id}&${depuis}`,
      })
    }
  }

  // Les campagnes du budget Ads du projet. À faire : tant qu'elle n'est pas lancée.
  const pageAds = p.pages.find((x) => x.genre === 'ads' && !x.suivi)?.titre ?? ''
  for (const c of p.campagnes) {
    const fait = c.etat !== 'alancer' || Boolean(c.meta_publiee_le || c.tiktok_publiee_le)
    const retard = !fait && Boolean(c.debut && c.debut < jour)
    const manque = fait ? '' : manqueCampagne(c)
    const brouillon = c.meta_campagne_id ? 'brouillon sur Meta' : c.tiktok_campagne_id ? 'brouillon sur TikTok' : ''
    const etat: EtatElement = fait
      ? c.etat === 'terminee'
        ? { genre: 'discret', icone: 'croix', label: 'Terminée' }
        : c.etat === 'pause'
          ? { genre: 'attention', icone: 'horloge', label: 'En pause' }
          : { genre: 'ok', icone: 'megaphone', label: 'En diffusion' }
      : manque
        ? { genre: 'attention', icone: 'crayon', label: 'À préparer' }
        : retard
          ? EN_RETARD
          : { genre: 'discret', icone: 'horloge', label: 'À lancer' }
    elements.push({
      ...commun,
      cle: `campagne-${c.id}`,
      genre: 'campagne',
      titre: c.nom,
      date: c.debut,
      page: pageAds,
      etat,
      sous: fait ? '' : manque ? minuscule(manque) : retard ? depuisCombien(c.debut as string, jour) : brouillon,
      fait,
      retard,
      // Sa fenêtre ne s'ouvre que sur un budget ouvert ; sinon, son budget.
      href: c.budget_ouvert ? `/plan/campagne?id=${c.id}&apres=${encodeURIComponent(retour)}` : `/clients/${c.client_id}/budgets/${c.budget_id}`,
    })
  }
  return elements
}

// L'ordre d'une liste : par date, puis par heure. Sans date : ce qui demande une action d'abord, dans l'ordre du projet.
const RANG_ETAT: Record<GenreEtiquette, number> = { alerte: 0, attention: 1, neutre: 2, discret: 3, ok: 4 }
const RANG_GENRE: Record<GenreElement, number> = { campagne: 0, tache: 1, video: 2, visuel: 3, publication: 4, page: 5 }
const parDateEtHeure = (a: ElementPlanning, b: ElementPlanning) => (a.date ?? '').localeCompare(b.date ?? '') || a.heure.localeCompare(b.heure)

// « À faire » en quatre groupes : en retard, cette semaine (les 7 jours qui viennent), plus tard, et sans date à la fin.
export type GroupeAFaire = { titre: string; elements: ElementPlanning[] }
export function grouperAFaire(elements: ElementPlanning[], jour: string): GroupeAFaire[] {
  const reste = elements.filter((e) => !e.fait)
  const fin = ajouterJours(jour, 6)
  const dates = reste.filter((e) => e.date).sort(parDateEtHeure)
  const groupes: GroupeAFaire[] = [
    { titre: 'En retard', elements: dates.filter((e) => e.retard) },
    { titre: 'Cette semaine', elements: dates.filter((e) => !e.retard && (e.date as string) <= fin) },
    { titre: 'Plus tard', elements: dates.filter((e) => !e.retard && (e.date as string) > fin) },
    { titre: 'Sans date', elements: reste.filter((e) => !e.date).sort((a, b) => RANG_ETAT[a.etat.genre] - RANG_ETAT[b.etat.genre] || RANG_GENRE[a.genre] - RANG_GENRE[b.genre]) },
  ]
  return groupes.filter((g) => g.elements.length)
}

// Ce qui bloque un projet : ce qui est en retard, et ce qui attend le client.
export const aDebloquer = (elements: ElementPlanning[]) => elements.filter((e) => !e.fait && (e.retard || e.attente)).length
