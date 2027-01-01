import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { pubsDesElements } from '@/components/AdsProjet'
import { FormPublication, type ContenuChoix } from '@/components/FormsMissions'
import { TablePubs } from '@/components/Projets'
import { passerALaMain, reessayerEnvoi } from '@/app/(app)/clients/projets-actions'
import { Icone, Message, classeBouton } from '@/components/ui'
import { contexteEnvoi, lireEnvois } from '@/lib/donnees-envoi-publications'
import { direEchec, etatEnvoi } from '@/lib/envoi-publications'
import { lireJournal, lireMission } from '@/lib/donnees-missions'
import { estRetourGroupe, formatPublicationVideo, nomPlateforme, retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Publication' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
// « 30/12 12:30 », à l'heure d'Algérie.
const QUAND = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// Ajouter ou modifier une publication (maquette validée le 22/12/2026). « contenu » : la vidéo ou le visuel à planifier.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page) && p.genre === 'publications')
  if (!page) notFound()
  const idPublication = un(sp.id)
  const publication = idPublication ? (page.publications.find((p) => p.id === idPublication) ?? null) : null
  if (idPublication && !publication) notFound()
  // Les vidéos (Stratégie créatives) et les visuels (Design) du projet, sauf ceux annulés ou partis dans un autre projet.
  const contenus: ContenuChoix[] = []
  for (const p of m.pages) {
    if (p.suivi) continue
    if (p.genre === 'creatives')
      for (const v of p.videos.filter((x) => !x.suivi))
        contenus.push({ valeur: `video:${p.id}:${v.id}`, titre: v.titre, sous: [v.format, v.duree ? `${v.duree} s` : '', p.titre].filter(Boolean).join(' · '), genre: 'video', format: formatPublicationVideo(v.format), prevue: v.prevue, vignette: v.fichier ? `/api/drive/vignette?id=${v.fichier.id}` : undefined })
    if (p.genre === 'design')
      p.visuels.forEach((v, i) => {
        if (v.suivi) return
        const debut = v.texte.length > 44 ? `${v.texte.slice(0, 40).trimEnd()} …` : v.texte
        contenus.push({ valeur: `visuel:${p.id}:${v.id}`, titre: `Visuel ${i + 1} : « ${debut} »`, sous: [v.format, p.titre].filter(Boolean).join(' · '), genre: 'visuel', format: v.fichiers.length > 1 ? 'Carrousel' : v.format === 'Story' ? 'Story' : 'Post', prevue: v.date, vignette: v.fichiers[0] ? `/api/drive/vignette?id=${v.fichiers[0].id}` : undefined })
      })
  }
  const demande = un(sp.contenu)
  const contenu = publication?.contenu ? `${publication.contenu.genre}:${publication.contenu.page}:${publication.contenu.id}` : contenus.some((c) => c.valeur === demande) ? demande : ''
  const journal = publication ? (await lireJournal(page.id)).filter((e) => e.element === publication.id) : []
  // L'envoi automatique (maquette validée le 31/12/2026) : ce que la fenêtre vérifie, et d'où déposer le fichier qui manque
  // (la fenêtre de la vidéo ou du visuel, qui revient ici). Une nouvelle publication part en automatique dès que « Publier »
  // est accordé chez Meta ; avant, elle reste à la main, comme toujours.
  const base = `/clients/${id}/projets/${m.id}`
  const ctx = await contexteEnvoi(m, (c) => `${base}/${c.genre}?page=${c.page}&id=${c.id}&depuis=${publication ? `pub.${page.id}.${publication.id}` : `pubn.${page.id}.${c.genre}.${c.page}.${c.id}`}`)
  const envoi = { ctx, defaut: ctx.meta.connecte && (ctx.meta.facebook || ctx.meta.instagram) ? ('auto' as const) : ('main' as const) }
  // Ce qui s'est passé à l'envoi : un échec (sa raison, « Réessayer », « Passer à la main »), ou un envoi en cours.
  const etat = publication?.envoi === 'auto' ? etatEnvoi(publication, await lireEnvois(page.id)) : null
  const champs = publication ? (
    <>
      <input type="hidden" name="mission_id" value={m.id} />
      <input type="hidden" name="page_id" value={page.id} />
      <input type="hidden" name="id" value={publication.id} />
    </>
  ) : null
  const haut =
    etat?.genre === 'echec' ? (
      <div className="pile" style={{ gap: 10 }}>
        <Message genre="erreur">
          Envoi du {QUAND.format(new Date(etat.le)).replace(' ', ' à ')} : {direEchec(etat, nomPlateforme).replace(/\.$/, '')}.
        </Message>
        <div className="ligne" style={{ gap: 8 }}>
          <form action={reessayerEnvoi}>
            {champs}
            <button type="submit" className={classeBouton('principal', 'petit')}>
              <Icone nom="cycle" taille={15} />
              Réessayer
            </button>
          </form>
          <form action={passerALaMain}>
            {champs}
            <button type="submit" className={classeBouton('secondaire', 'petit')}>
              Passer à la main
            </button>
          </form>
        </div>
      </div>
    ) : etat?.genre === 'encours' ? (
      <Message genre="ok">L’envoi est en cours. Il continue tout seul : rouvre la publication dans une minute.</Message>
    ) : undefined
  // Une pub montre aussi les pubs liées de son contenu.
  const source = publication?.diffusion === 'pub' && publication.contenu ? m.pages.find((p) => p.id === publication.contenu?.page) : undefined
  const element =
    publication?.contenu?.genre === 'video' ? source?.videos.find((v) => v.id === publication.contenu?.id) : publication?.contenu?.genre === 'visuel' ? source?.visuels.find((v) => v.id === publication.contenu?.id) : undefined
  const liees = element?.pubs.length && m.budget_id ? ((await pubsDesElements(m.budget_id, [element])).get(element.id) ?? []) : []
  const pubs = liees.length ? (
    <section className="pile" style={{ gap: 10 }}>
      <h2 className="ligne" style={{ gap: 8, fontSize: 17 }}>
        Pubs liées
        <span className="pj-compte">{liees.length}</span>
      </h2>
      <TablePubs pubs={liees} compact />
    </section>
  ) : undefined
  return <FormPublication m={m} page={page} publication={publication} contenus={contenus} contenu={contenu} retour={retourDepuis(id, m.id, estRetourGroupe(un(sp.depuis)) || m.pages.some((p) => p.id === un(sp.depuis)) ? un(sp.depuis) : page.id)} journal={journal} pubs={pubs} envoi={envoi} haut={haut} />
}
