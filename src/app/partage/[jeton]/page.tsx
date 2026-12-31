import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Copier } from '@/components/Copier'
import { DeposerFichiers, MarquerPubliee } from '@/components/DepotDesigner'
import { ChampsBriefPage, DetailsBlocs, EtatVisuel, FichiersVisuel } from '@/components/Projets'
import { TableMonteur } from '@/components/TableMonteur'
import { Icone, classeBouton } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { depotOuvert } from '@/lib/depot-designer'
import { driveDisponible } from '@/lib/donnees-drive'
import { formatDuFichier, jourMois, nomPlateforme, versBlocs, versBriefPage, versVisuels, type Visuel } from '@/lib/missions'
import { livrable, videosPartagees } from '@/lib/partage-monteur'
import { publicationsPartagees, type PublicationCm } from '@/lib/partage-publications'
import { createClient } from '@/lib/supabase/server'

// Le titre de l'onglet : « Design » pour le designer, « Publications » pour le community manager, « Vidéos » pour le monteur.
export async function generateMetadata({ params }: { params: Promise<{ jeton: string }> }): Promise<Metadata> {
  const { jeton } = await params
  let titre = 'Design'
  if (/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) {
    const supabase = await createClient()
    const { data } = await supabase.rpc('projet_partage', { p_jeton: jeton })
    const genre = (data as { genre?: string } | null)?.genre
    if (genre === 'publications') titre = 'Publications'
    if (genre === 'creatives') titre = 'Vidéos'
  }
  return { title: titre, robots: { index: false, follow: false } }
}

// ---------- Le lien du community manager (maquette validée le 22/12/2026) ----------

const quand = (x: PublicationCm) => {
  if (!x.date) return 'Date à fixer'
  const jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${x.date}T00:00:00Z`))
  return `${jour.charAt(0).toUpperCase()}${jour.slice(1)}${x.heure ? ` à ${x.heure}` : ''}`
}

// Une publication à faire : le média à télécharger, quand et où, la légende à copier, le lien ou le bouton, puis le lien du
// post à coller et « Marquer publiée ».
function UnePublication({ x, jeton }: { x: PublicationCm; jeton: string }) {
  const vignette = x.fichiers[0] ? `/partage/${jeton}/vignette?id=${x.fichiers[0].id}` : ''
  return (
    <div className="pu-publication">
      <div className="pu-media">
        <span className="pu-grande-vignette" style={vignette ? { backgroundImage: `url("${vignette}")` } : undefined} aria-hidden="true">
          {x.video ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5.5v13l10.5-6.5z" />
            </svg>
          ) : !vignette ? (
            <Icone nom="image" taille={18} />
          ) : null}
        </span>
        {x.fichiers.map((f) => {
          const forme = formatDuFichier(f)
          return (
            <a key={f.id} className={classeBouton('secondaire', 'petit')} href={`/partage/${jeton}/fichier?id=${f.id}`} download>
              <Icone nom="telecharger" taille={15} />
              {x.fichiers.length > 1 ? (forme ? `${forme.charAt(0).toUpperCase()}${forme.slice(1)}` : f.nom) : 'Télécharger'}
            </a>
          )
        })}
      </div>
      <div className="pile" style={{ gap: 12, minWidth: 0 }}>
        <div className="deux-lignes" style={{ gap: 6 }}>
          <span className="fort" style={{ fontSize: 17 }}>
            {quand(x)}
          </span>
          <span className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
            {x.plateformes.map((p) => (
              <span key={p} className="pj-puce-info">
                {nomPlateforme(p)}
              </span>
            ))}
            {x.format && <span className="pj-puce-info">{x.format}</span>}
            <span className="petit">{x.titre}</span>
          </span>
        </div>
        {x.legende && (
          <div className="pile" style={{ gap: 6 }}>
            <div className="ligne entre">
              <span className="pu-titre-champ">Légende</span>
              <Copier texte={x.legende} label="Copier la légende" bouton />
            </div>
            <p className="pu-texte-boite">{x.legende}</p>
          </div>
        )}
        {x.lien && (
          <div className="deux-lignes" style={{ gap: 2 }}>
            <span className="pu-titre-champ">Lien ou bouton</span>
            <span style={{ overflowWrap: 'anywhere' }}>{x.lien}</span>
          </div>
        )}
        <MarquerPubliee jeton={jeton} publication={x.id} />
      </div>
    </div>
  )
}

async function PublicationsCm({ jeton }: { jeton: string }) {
  const lu = await publicationsPartagees(jeton)
  if (!lu) notFound()
  const aPublier = lu.liste.filter((x) => x.statut !== 'publiee')
  const publiees = lu.liste.filter((x) => x.statut === 'publiee').sort((a, b) => (b.publiee_le ?? '').localeCompare(a.publiee_le ?? ''))
  return (
    <div className="pile" style={{ gap: 24 }}>
      <div className="deux-lignes" style={{ gap: 4 }}>
        <h1 style={{ fontSize: 26 }}>Publications à faire</h1>
        <span className="sous">
          {lu.client}, {lu.projet}
        </span>
      </div>
      <section className="carte pile">
        <div className="ligne entre">
          <h2>À publier</h2>
          <span className="pj-compte">
            {aPublier.length} {aPublier.length > 1 ? 'publications' : 'publication'}
          </span>
        </div>
        {aPublier.length ? (
          aPublier.map((x) => <UnePublication key={x.id} x={x} jeton={jeton} />)
        ) : (
          <p className="sous" style={{ margin: 0 }}>
            Rien à publier pour l’instant.
          </p>
        )}
      </section>
      <section className="carte pile">
        <h2>Publiées</h2>
        {publiees.length ? (
          <div className="tableau bloc" style={{ margin: 0 }}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Publiée le</th>
                  <th scope="col">Contenu</th>
                  <th scope="col">Où</th>
                  <th scope="col">Post</th>
                </tr>
              </thead>
              <tbody>
                {publiees.map((x) => (
                  <tr key={x.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{x.publiee_le ? dateFr(x.publiee_le) : '—'}</td>
                    <td>{x.titre}</td>
                    <td>{x.plateformes.map(nomPlateforme).join(', ') || '—'}</td>
                    <td>
                      {x.lien_post ? (
                        <a className="lien-rouge" href={x.lien_post} target="_blank" rel="noreferrer">
                          Voir le post
                        </a>
                      ) : (
                        <span className="sous">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sous" style={{ margin: 0 }}>
            Rien de publié pour l’instant.
          </p>
        )}
      </section>
    </div>
  )
}

// ---------- Le lien du monteur (proposition validée le 31/12/2026) ----------

// La page Stratégie créatives d'un projet, partagée avec le monteur : ses vidéos, et pour chacune la vidéo finale à
// déposer. Sans compte, par son lien ; jamais le brief, la stratégie, les notes ni les tâches.
async function VideosMonteur({ jeton }: { jeton: string }) {
  const lu = await videosPartagees(jeton)
  if (!lu) notFound()
  const ouvert = await driveDisponible(lu.page.user_id)
  const videos = lu.page.videos
  const nombre = videos.filter((v) => !v.suivi).length
  return (
    <div className="pile" style={{ gap: 24 }}>
      <div className="deux-lignes" style={{ gap: 4 }}>
        <h1 style={{ fontSize: 26 }}>Vidéos à monter</h1>
        <span className="sous">
          {lu.client}, {lu.mission.nom}
        </span>
      </div>
      <section className="carte pile">
        <div className="ligne entre">
          <h2>Vidéos</h2>
          <span className="pj-compte">
            {nombre} {nombre > 1 ? 'vidéos' : 'vidéo'}
          </span>
        </div>
        <TableMonteur videos={videos} jeton={jeton} ouvert={ouvert} prend={livrable} />
      </section>
    </div>
  )
}

// ---------- Le lien du designer ----------

// Les visuels à faire, côté designer, avec ses fichiers (dépôt : maquette validée le 22/12/2026) : il dépose ceux d'un
// visuel, qui attend alors ma validation ; une retouche demandée montre ce qu'il faut reprendre et rouvre le dépôt.
function TableDepot({ visuels, jeton, depot }: { visuels: Visuel[]; jeton: string; depot: boolean }) {
  if (!visuels.length) return <p className="sous" style={{ padding: '14px 24px' }}>Aucun visuel pour l’instant.</p>
  const vignette = (f: { id: string }) => `/partage/${jeton}/vignette?id=${f.id}`
  const deposer = (v: Visuel) => (depot ? <DeposerFichiers jeton={jeton} visuel={v.id} /> : <span className="sous">—</span>)
  const fichiers = (v: Visuel) => {
    if (v.suivi) return <span className="sous">—</span>
    if (v.statut === 'avalider')
      return (
        <FichiersVisuel fichiers={v.fichiers} vignette={vignette}>
          <span className="petit">{v.depose_le ? `Envoyés le ${jourMois(v.depose_le)}, en attente de validation` : 'En attente de validation'}</span>
        </FichiersVisuel>
      )
    if (v.statut === 'livre') return v.fichiers.length ? <FichiersVisuel fichiers={v.fichiers} vignette={vignette} /> : <span className="sous">—</span>
    if (v.statut === 'retouche')
      return (
        <div className="pile" style={{ gap: 8 }}>
          {v.retouche && <p className="pj-remarque">« {v.retouche} »</p>}
          {deposer(v)}
        </div>
      )
    return deposer(v)
  }
  return (
    <div className="tableau bloc pj-defile" style={{ margin: 0 }}>
      <table>
        <thead>
          <tr>
            <th scope="col" style={{ width: 44 }}>
              N°
            </th>
            <th scope="col">Date</th>
            <th scope="col">Format</th>
            <th scope="col">Texte sur le visuel</th>
            <th scope="col">Statut</th>
            <th scope="col">Fichiers</th>
          </tr>
        </thead>
        <tbody>
          {visuels.map((v, i) => (
            <tr key={v.id} className={v.suivi ? 'sv-ligne-suivie' : undefined}>
              <td>{i + 1}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{v.date ? dateFr(v.date) : <span className="sous">À fixer</span>}</td>
              <td>{v.format}</td>
              <td>
                <span className={v.suivi === 'annulee' ? 'barre' : undefined}>« {v.texte} »</span>
              </td>
              <td>
                <EtatVisuel v={v} />
              </td>
              <td>{fichiers(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// La page Design d'un projet, partagée avec le designer (proposition 3) : son brief, les visuels à faire, la charte et les
// formats. Sans compte, par son lien ; jamais les notes internes ni les tâches.
async function PageDesign({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) notFound()
  const supabase = await createClient()
  const { data } = await supabase.rpc('projet_partage', { p_jeton: jeton })
  const lu = data as { projet: string; client: string; titre: string; genre: string; brief: unknown; echeance: string | null; blocs: unknown; visuels: unknown } | null
  if (!lu) notFound()
  if (lu.genre === 'publications') return <PublicationsCm jeton={jeton} />
  if (lu.genre === 'creatives') return <VideosMonteur jeton={jeton} />
  const brief = versBriefPage(lu.brief)
  const blocs = versBlocs(lu.blocs)
  const visuels = versVisuels(lu.visuels)
  const depot = await depotOuvert(jeton)
  const remplis = ChampsBriefPage.filter(([cle]) => (brief as Record<string, string>)[cle])
  return (
    <div className="pile" style={{ gap: 24 }}>
      <div className="deux-lignes" style={{ gap: 4 }}>
        <h1 style={{ fontSize: 26 }}>{lu.titre}</h1>
        <span className="sous">
          {lu.client}, {lu.projet}
        </span>
      </div>
      {(remplis.length > 0 || lu.echeance) && (
        <section className="carte pile">
          <h2>Brief</h2>
          <dl className="coordonnees">
            {remplis.map(([cle, label]) => (
              <div key={cle}>
                <dt>{label}</dt>
                <dd style={{ whiteSpace: 'pre-line' }}>{(brief as Record<string, string>)[cle]}</dd>
              </div>
            ))}
            {lu.echeance && (
              <div>
                <dt>Échéance</dt>
                <dd>{dateFr(lu.echeance)}</dd>
              </div>
            )}
          </dl>
        </section>
      )}
      <section className="carte pile">
        <h2>Visuels à faire</h2>
        <TableDepot visuels={visuels} jeton={jeton} depot={depot} />
      </section>
      {blocs.length > 0 && (
        <section className="carte pile">
          <h2>Charte et formats</h2>
          <div className="pj-doc">
            <DetailsBlocs blocs={blocs} titreSection="Charte et formats" />
          </div>
        </section>
      )}
    </div>
  )
}

export default function DesignPartage({ params }: { params: Promise<{ jeton: string }> }) {
  return (
    <div className="fond">
      <main className="rapport-public">
        <Suspense fallback={<p className="attente">Chargement…</p>}>
          <PageDesign params={params} />
        </Suspense>
      </main>
    </div>
  )
}
