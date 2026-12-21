import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { PastilleProjetClient, rienDePublie } from '@/components/EspaceProjets'
import { Entete, Icone, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { lireMesAbonnements, lireMesAds, lireMesFactures, lireMonEspace, societesDeLEspace } from '@/lib/espace-client'
import { lireMesProjets } from '@/lib/espace-projets'
import { budgetRegarde, budgetsMontres, nomPourClient, resultatsDuBudget } from '@/lib/espace-resume'
import { da, nombre } from '@/lib/format'
import { ICONE_PAGE } from '@/lib/missions'
import { cheminEspace, clientVu } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Mon espace' }

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`

// L'accueil de l'espace (maquette validée le 21/12/2026) : son budget, son premier résultat, sa dernière facture, sa prochaine
// échéance, puis ses derniers livrables et ses projets. Une agence arrive sur ses clients.
export default async function MonEspace() {
  const espace = await lireMonEspace()
  if (!espace) notFound()
  // Une agence arrive sur ses clients (dans la vue client de ma fiche, qui n'a pas « Mes clients » : sur ses devis).
  if (espace.client.type === 'agence') redirect(clientVu() ? cheminEspace('/espace/devis') : '/espace/clients')
  const [ads, { factures }, abonnements, projets] = await Promise.all([lireMesAds(), lireMesFactures(), lireMesAbonnements(), lireMesProjets()])
  const base = cheminEspace('/espace')
  const societes = societesDeLEspace(espace)
  const bc = espace.client.budget_ads === 'bc'

  const chiffres: Chiffre[] = []
  if (espace.client.budget_ads !== 'compte_client' && ads.budgets.length > 0) {
    const montres = budgetsMontres(ads.budgets, bc)
    const budget = montres.reduce((s, b) => s + b.budget, 0)
    const consomme = montres.reduce((s, b) => s + b.consomme, 0)
    chiffres.push({
      label: 'Budget disponible',
      valeur: montres.length ? da(Math.max(0, budget - consomme)) : '—',
      note: montres.length ? `sur ${da(budget)}${bc ? '' : ' payés'}` : `Aucun ${bc ? 'bon de commande' : 'budget'} en cours`,
    })
  }
  const regarde = budgetRegarde(ads.budgets)
  const premier = regarde ? resultatsDuBudget(ads, regarde)[0] : undefined
  if (regarde && premier) chiffres.push({ label: premier.label, valeur: nombre(premier.valeur), note: nomPourClient(regarde, projets) })
  const derniere = factures[0]
  if (derniere) chiffres.push({ label: 'Dernière facture', valeur: da(derniere.total), note: `${derniere.numero}, ${derniere.reste > 0 ? `reste ${da(derniere.reste)}` : 'payée'}` })
  const prochain = abonnements.flatMap((a) => a.elements.map((e) => ({ nom: e.nom, echeance: a.echeance }))).sort((a, b) => a.echeance.localeCompare(b.echeance))[0]
  chiffres.push({ label: 'Prochaine échéance', valeur: prochain ? dateFr(prochain.echeance) : '—', note: prochain ? prochain.nom : 'Rien à renouveler' })

  // Ses derniers livrables : les briefs et les pages publiés, les plus récents d'abord.
  const livrables = projets
    .flatMap((p) => [
      ...(p.brief && p.brief_publie_le ? [{ p, id: `brief-${p.id}`, icone: ICONE_PAGE.brief, titre: 'Brief', le: p.brief_publie_le, lien: `${base}/projets/${p.id}`, mot: 'publié' }] : []),
      ...p.pages.map((g) => ({ p, id: g.id, icone: ICONE_PAGE[g.genre], titre: g.titre, le: g.publiee_le, lien: `${base}/projets/${p.id}?page=${g.id}`, mot: 'publiée' })),
    ])
    .sort((a, b) => b.le.localeCompare(a.le))
    .slice(0, 4)

  return (
    <>
      <Entete titre="Mon espace" sous={societes.length > 1 && espace.groupe ? `${espace.groupe.nom} : ${societes.map((s) => s.nom).join(' et ')}.` : espace.client.nom} />
      <Tuiles chiffres={chiffres} />
      <div className="pj-deux">
        <section className="pile">
          <div className="ligne entre">
            <h2>Livrables récents</h2>
            <Link className="lien fort" href={`${base}/projets`}>
              Tous les projets
            </Link>
          </div>
          <div className="pj-bord">
            {livrables.length ? (
              <ul className="pj-liste">
                {livrables.map((l) => (
                  <li key={l.id}>
                    <span className="pj-ic">
                      <Icone nom={l.icone} taille={17} />
                    </span>
                    <div className="deux-lignes pj-flex">
                      <span className="fort">{l.titre}</span>
                      <span className="petit">
                        {l.p.nom}, {l.mot} le {dateFr(l.le)}
                      </span>
                    </div>
                    <Link className={classeBouton('secondaire', 'petit')} href={l.lien}>
                      <Icone nom="oeil" taille={15} />
                      Voir
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sous" style={{ padding: '14px 24px' }}>
                Rien n’est encore publié.
              </p>
            )}
          </div>
        </section>
        <section className="pile">
          <div className="ligne entre">
            <h2>Vos projets</h2>
            <span className="pj-compte">{projets.length}</span>
          </div>
          <div className="pj-bord pj-defile">
            {projets.length ? (
              <ul className="pj-liste">
                {projets.map((p) => {
                  const rien = rienDePublie(p)
                  return (
                    <li key={p.id}>
                      <span className="pj-ic">
                        <Icone nom="dossier" taille={17} />
                      </span>
                      <div className="deux-lignes pj-flex">
                        {rien ? (
                          <span className="fort">{p.nom}</span>
                        ) : (
                          <Link className="fort" href={`${base}/projets/${p.id}`}>
                            {p.nom}
                          </Link>
                        )}
                        <span className="petit">{rien ? 'Rien n’est encore publié' : p.pages.length ? pluriel(p.pages.length, 'page publiée', 'pages publiées') : 'Brief publié'}</span>
                      </div>
                      <PastilleProjetClient p={p} />
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="sous" style={{ padding: '14px 24px' }}>
                Aucun projet pour l’instant.
              </p>
            )}
          </div>
        </section>
      </div>
    </>
  )
}
