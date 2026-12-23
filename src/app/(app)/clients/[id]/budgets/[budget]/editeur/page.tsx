import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import FicheAd from '@/app/(dialogue)/plan/ad/page'
import FicheAdSet from '@/app/(dialogue)/plan/adset/page'
import FicheCampagne from '@/app/(dialogue)/plan/campagne/page'
import Copies from '@/app/(dialogue)/plan/copies/page'
import { coutDe, resultatsDe } from '@/components/plan'
import { Icone } from '@/components/ui'
import { ETATS_CAMPAGNE, avancement, nomAd, nomAdSet } from '@/lib/ads'
import { nomBudget } from '@/lib/budgets'
import { lireBudget, lireClient, listerCampagnes } from '@/lib/donnees'
import { lirePlanMeta, type ChiffresMeta } from '@/lib/donnees-plan-meta'
import { nombre, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Éditeur du plan' }

const TONS: Record<string, string> = { ok: 'var(--vert)', attention: '#c98a12', alerte: 'var(--sombre)', neutre: 'var(--gris)', discret: '#c7c7cf' }
const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

// L'éditeur du plan, comme l'édition dans le gestionnaire de pubs : à gauche l'arbre campagne › ad sets › ads,
// au centre toute la configuration de ce qui est choisi, à droite ses chiffres et ses actions.
export default async function Editeur({ params, searchParams }: { params: Promise<{ id: string; budget: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, budget: budgetId }, sp] = await Promise.all([params, searchParams])
  const [client, budget, campagnes] = await Promise.all([lireClient(id), lireBudget(budgetId), listerCampagnes(budgetId)])
  if (!client || !budget || budget.client_id !== client.id) notFound()
  const planMeta = await lirePlanMeta(campagnes)
  const base = `/clients/${client.id}/budgets/${budget.id}/editeur`
  const c = campagnes.find((x) => x.id === un(sp.campagne)) ?? campagnes[0]
  const adset = c?.adsets.find((a) => a.id === un(sp.adset))
  const ad = c?.adsets.flatMap((a) => a.ads).find((x) => x.id === un(sp.ad))
  const nouveau = un(sp.nouveau)
  const copie = un(sp.copie)
  const url = (q: Record<string, string | undefined>) => `${base}?${Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('&')}`
  const ici = url({ campagne: c?.id, adset: adset?.id, ad: ad?.id })

  // Ce qui s'affiche au centre.
  let centre: React.ReactNode = <p className="sous">Aucune campagne pour l’instant : ajoute la première avec « Ajouter une campagne ».</p>
  if (nouveau === 'campagne') centre = <FicheCampagne searchParams={Promise.resolve({ budget: budget.id, apres: base })} />
  else if (c && nouveau === 'adset') centre = <FicheAdSet searchParams={Promise.resolve({ campagne: c.id, apres: url({ campagne: c.id }) })} />
  else if (c && nouveau === 'ad') centre = <FicheAd searchParams={Promise.resolve({ campagne: c.id, adset: adset?.id, apres: url({ campagne: c.id, adset: adset?.id }) })} />
  else if (c && copie === 'adset' && adset) centre = <Copies searchParams={Promise.resolve({ campagne: c.id, adset: adset.id, apres: url({ campagne: c.id }) })} />
  else if (c && copie === 'ad' && ad) centre = <Copies searchParams={Promise.resolve({ campagne: c.id, ad: ad.id, apres: url({ campagne: c.id, adset: ad.adset_id }) })} />
  else if (c && ad) centre = <FicheAd searchParams={Promise.resolve({ campagne: c.id, id: ad.id, apres: ici })} />
  else if (c && adset) centre = <FicheAdSet searchParams={Promise.resolve({ campagne: c.id, id: adset.id, apres: ici })} />
  else if (c) centre = <FicheCampagne searchParams={Promise.resolve({ id: c.id, apres: ici })} />

  // À droite : les chiffres de ce qui est choisi (ceux de Meta quand il y est), et ce qu'on peut en faire.
  const m: ChiffresMeta | undefined = ad?.meta_ad_id ? planMeta.ads.get(ad.meta_ad_id) : adset?.meta_adset_id ? planMeta.adsets.get(adset.meta_adset_id) : !adset && !ad && c?.meta_campagne_id ? planMeta.campagnes.get(c.meta_campagne_id) : undefined
  const suivi = c ? avancement(c) : null
  const nomChoisi = !c ? '' : ad ? nomAd(c.nom, c.adsets.find((a) => a.id === ad.adset_id)?.ordre ?? 1, ad.ordre) : adset ? nomAdSet(c.nom, adset.ordre) : c.nom
  const diffusion = m ? m.diffusion : c?.meta_campagne_id && !c.meta_publiee_le ? { label: 'Brouillon sur Meta', ton: 'attention' } : c?.tiktok_envoyee_le && !c.tiktok_publiee_le ? { label: 'Brouillon sur TikTok', ton: 'attention' } : { label: c ? (ETATS_CAMPAGNE[c.etat] ?? c.etat) : '', ton: 'neutre' }

  return (
    <div className="editeur">
      <aside className="editeur-arbre verre">
        <div className="ligne entre" style={{ gap: 8 }}>
          <Link href={`/clients/${client.id}/budgets/${budget.id}`} className="lien petit">
            ‹ Plan média
          </Link>
          <Link href={url({ nouveau: 'campagne' })} className="lien petit">
            + Campagne
          </Link>
        </div>
        <p className="petit" style={{ margin: '6px 0 10px' }}>
          {nomBudget(budget)}, {client.nom}
        </p>
        <nav aria-label="Campagnes, ad sets et ads">
          {campagnes.map((x) => {
            const ouverte = x.id === c?.id
            return (
              <div key={x.id} className="arbre-bloc">
                <Link href={url({ campagne: x.id })} className={`arbre-ligne niveau-1${ouverte && !adset && !ad && !nouveau && !copie ? ' choisi' : ''}`} title={x.nom}>
                  <Icone nom="megaphone" taille={15} />
                  <span>{x.nom}</span>
                </Link>
                {ouverte &&
                  x.adsets.map((a) => (
                    <div key={a.id}>
                      <Link href={url({ campagne: x.id, adset: a.id })} className={`arbre-ligne niveau-2${adset?.id === a.id && !ad && !nouveau && !copie ? ' choisi' : ''}`} title={nomAdSet(x.nom, a.ordre)}>
                        <Icone nom="tableau" taille={14} />
                        <span>Ad set {a.ordre}</span>
                      </Link>
                      {a.ads.map((d) => (
                        <Link key={d.id} href={url({ campagne: x.id, ad: d.id })} className={`arbre-ligne niveau-3${ad?.id === d.id && !copie ? ' choisi' : ''}`} title={nomAd(x.nom, a.ordre, d.ordre)}>
                          <Icone nom="image" taille={14} />
                          <span>Ad {d.ordre}</span>
                        </Link>
                      ))}
                    </div>
                  ))}
                {ouverte && x.etat !== 'terminee' && (
                  <div className="ligne" style={{ gap: 12, padding: '4px 0 8px 28px' }}>
                    <Link href={url({ campagne: x.id, nouveau: 'adset' })} className="lien petit">
                      + Ad set
                    </Link>
                    {x.adsets.length > 0 && (
                      <Link href={url({ campagne: x.id, adset: adset?.id ?? ad?.adset_id, nouveau: 'ad' })} className="lien petit">
                        + Ad
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
      </aside>

      <section className="editeur-centre verre">
        {c && (
          <p className="petit editeur-fil">
            <Link href={url({ campagne: c.id })} className="lien">
              {c.nom}
            </Link>
            {(adset || ad) && (
              <>
                {' › '}
                <Link href={url({ campagne: c.id, adset: adset?.id ?? ad?.adset_id })} className="lien">
                  Ad set {c.adsets.find((a) => a.id === (adset?.id ?? ad?.adset_id))?.ordre}
                </Link>
              </>
            )}
            {ad && <> › Ad {ad.ordre}</>}
          </p>
        )}
        <div className="editeur-formulaire">{centre}</div>
      </section>

      {c && (
        <aside className="editeur-droite">
          <div className="verre editeur-carte">
            <p className="fort" style={{ overflowWrap: 'anywhere', margin: 0 }}>
              {nomChoisi}
            </p>
            <span className="diffusion" style={{ marginTop: 6 }}>
              <span className="point" style={{ background: TONS[diffusion.ton] ?? TONS.discret }} />
              {diffusion.label}
            </span>
            <dl className="editeur-chiffres">
              <div>
                <dt>Résultats</dt>
                <dd>{m?.resultats !== null && m?.resultats !== undefined ? `${nombre(m.resultats)} ${m.resultatsNom}` : !adset && !ad && suivi && c.etat !== 'alancer' ? `${nombre(suivi.resultat)} ${resultatsDe(c)}` : '—'}</dd>
              </div>
              <div>
                <dt>Coût par résultat</dt>
                <dd>{m?.cout ? m.cout.dit : !adset && !ad ? `${coutDe(c)} prévu` : '—'}</dd>
              </div>
              <div>
                <dt>Montant dépensé</dt>
                <dd>{m?.depense ? m.depense.dit : !adset && !ad && suivi && c.etat !== 'alancer' ? usd(suivi.depense) : '—'}</dd>
              </div>
              {!adset && !ad && (
                <div>
                  <dt>Objectif calculé</dt>
                  <dd>
                    {nombre(c.objectif_calcule)} {resultatsDe(c)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <div className="verre editeur-carte pile" style={{ gap: 10 }}>
            {c.plateforme === 'Meta' && (
              <Link href={c.meta_publiee_le && c.meta_campagne_id ? `/campagnes/meta/${c.meta_campagne_id}` : `/campagnes/envoyer/${c.id}`} className="lien">
                {!c.meta_campagne_id ? 'Envoyer à Meta' : c.meta_publiee_le ? 'Voir sur Meta' : 'Publier sur Meta'}
              </Link>
            )}
            {c.plateforme === 'TikTok' && (
              <Link href={`/campagnes/envoyer-tiktok/${c.id}`} className="lien">
                {!c.tiktok_campagne_id ? 'Envoyer à TikTok' : c.tiktok_envoyee_le && !c.tiktok_publiee_le ? 'Publier sur TikTok' : 'Voir dans TikTok'}
              </Link>
            )}
            {adset && c.etat !== 'terminee' && (
              <Link href={url({ campagne: c.id, adset: adset.id, copie: 'adset' })} className="lien">
                Dupliquer l’ad set
              </Link>
            )}
            {ad && c.etat !== 'terminee' && (
              <Link href={url({ campagne: c.id, ad: ad.id, copie: 'ad' })} className="lien">
                Dupliquer l’ad
              </Link>
            )}
            {!adset && !ad && c.etat !== 'terminee' && (
              <Link href={`/plan/actions?id=${c.id}`} className="lien">
                Actions (lancer, pause, arrêter…)
              </Link>
            )}
          </div>
        </aside>
      )}
    </div>
  )
}
