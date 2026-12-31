import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { pubsDesElements } from '@/components/AdsProjet'
import { FormVisuel, RetirerFichier } from '@/components/FormsMissions'
import { SectionPubsLiees, formeMini } from '@/components/Projets'
import { Icone } from '@/components/ui'
import { formatDuFichier } from '@/lib/missions'
import { lireJournal, lireMission } from '@/lib/donnees-missions'
import { estRetourGroupe, retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Visuel' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Ajouter ou modifier un visuel à faire (Design).
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  if (!page) notFound()
  const idVisuel = un(sp.id)
  const visuel = idVisuel ? (page.visuels.find((v) => v.id === idVisuel) ?? null) : null
  if (idVisuel && !visuel) notFound()
  // Un visuel existant : son suivi (maquette validée le 20/12/2026), sous le formulaire.
  const fenetre = (quoi: string) => `/clients/${id}/projets/${m.id}/suivi?quoi=${quoi}&page=${page.id}&visuel=${visuel?.id}`
  const suivi = visuel
    ? { journal: (await lireJournal(page.id)).filter((e) => e.element === visuel.id), reporter: fenetre('reporter'), reattribuer: fenetre('reattribuer'), annuler: fenetre('annuler') }
    : undefined
  // Ses pubs liées (maquette validée le 22/12/2026), quand le projet a un budget.
  const pubs = visuel && m.budget_id ? ((await pubsDesElements(m.budget_id, [visuel])).get(visuel.id) ?? []) : null
  const lier = visuel ? `/clients/${id}/projets/${m.id}/pubs?quoi=visuel&page=${page.id}&id=${visuel.id}` : ''
  // Ses fichiers déposés par le designer (22/12/2026) : chacun se retire (corbeille du Drive).
  const fichiers = visuel?.fichiers.length ? (
    <section className="pile" style={{ gap: 10 }}>
      <div className="ligne entre">
        <h2 className="ligne" style={{ gap: 8, fontSize: 17 }}>
          Fichiers déposés
          <span className="pj-compte">{visuel.fichiers.length}</span>
        </h2>
        {visuel.fichiers[0].dossier && (
          <a className="lien-rouge pj-lien-drive" href={`https://drive.google.com/drive/folders/${visuel.fichiers[0].dossier}`} target="_blank" rel="noreferrer">
            <Icone nom="dossier" taille={13} />
            Dans le Drive
          </a>
        )}
      </div>
      <ul className="pj-depot-liste">
        {visuel.fichiers.map((f) => {
          const [l, h] = formeMini(f)
          const forme = formatDuFichier(f)
          return (
            <li key={f.id}>
              <i className="pj-mini" style={{ width: l, height: h, backgroundImage: `url("/api/drive/vignette?id=${f.id}")` }} aria-hidden="true" />
              <span className="deux-lignes" style={{ flex: 1, minWidth: 0 }}>
                <span className="fort pj-depot-nom">{f.nom}</span>
                <span className="petit">{[forme ? `${forme.charAt(0).toUpperCase()}${forme.slice(1)}` : '', f.le ? `déposé le ${f.le.slice(8, 10)}/${f.le.slice(5, 7)}` : ''].filter(Boolean).join(', ')}</span>
              </span>
              <RetirerFichier m={m} page={page} visuel={visuel} fichier={f.id} />
            </li>
          )
        })}
      </ul>
    </section>
  ) : undefined
  return (
    <FormVisuel
      m={m}
      page={page}
      visuel={visuel}
      retour={retourDepuis(id, m.id, estRetourGroupe(un(sp.depuis)) || /^pubn?\./.test(un(sp.depuis)) ? un(sp.depuis) : page.id)}
      suivi={suivi}
      pubs={pubs ? <SectionPubsLiees pubs={pubs} lier={lier} /> : undefined}
      fichiers={fichiers}
    />
  )
}
