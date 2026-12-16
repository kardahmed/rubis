import type { Metadata } from 'next'
import Link from 'next/link'
import { ConversationNigrou } from '@/components/ConversationNigrou'
import { Remarque } from '@/components/plan'
import { TeteNigrou } from '@/components/TeteNigrou'
import { Icone, Message, classeBouton } from '@/components/ui'
import { avancement } from '@/lib/ads'
import { aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { compterAds, listerDemandes, listerToutesCampagnes } from '@/lib/donnees'
import { listerCampagnesMeta } from '@/lib/donnees-campagnes-meta'
import { lireRythmes } from '@/lib/donnees-rythme'
import { usd } from '@/lib/format'
import { ACTIONS, GENRES_REGLE, NIVEAUX, droitsDe, iaActive, phraseRegle, type Regle } from '@/lib/nigrou'
import { enDollars } from '@/lib/meta-libelles'
import { createClient } from '@/lib/supabase/server'
import { basculerRegle, creerRegle, enregistrerDroits, enregistrerReglagesNigrou, essaiSurPasse, essayerRegle, supprimerRegle } from './actions'

export const metadata: Metadata = { title: 'Nigrou' }

const COMPTES_ETAT: Record<number, [string, string]> = {
  2: ['Compte', 'est désactivé par Meta'],
  3: ['Paiement', 'n’est pas réglé'],
  7: ['Compte', 'est en examen chez Meta'],
  9: ['Paiement', 'est en délai de grâce'],
  100: ['Compte', 'est en cours de fermeture'],
  101: ['Compte', 'est fermé'],
}
const RESULTATS: Record<string, [string, string]> = {
  fait: ['Fait, vérifié sur Meta', 'ok'],
  refuse_droits: ['Refusé : bloqué par ses droits', 'neutre'],
  refuse_regle: ['Refusé : ta règle', 'neutre'],
  erreur: ['Meta a refusé', 'alerte'],
  prepare: ['Préparé, attend ton oui', 'attention'],
  prevenu: ['Te l’a dit', 'neutre'],
}

type Point = { etiquette: string; titre: string; detail: string; lien?: { href: string; label: string; externe?: boolean } }

// Nigrou : le point du matin (calculé à l'ouverture, sur ce que Rubis a lu), ce qu'il propose, la conversation,
// ses droits sur Meta, tes règles, son journal et ses réglages.
export default async function PageNigrou({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const un = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '')
  const supabase = await createClient()
  const [reglagesLus, reglesLues, journalLu, comptesLus, internesLus, metas, plans, demandes, ads, rythmes] = await Promise.all([
    supabase.from('nigrou_reglages').select('heure_point,par_email,droits').maybeSingle(),
    supabase.from('nigrou_regles').select('id,nom,genre,seuil,jours,alors,active,declenchee_le').order('cree_le'),
    supabase.from('nigrou_journal').select('id,origine,demande,cible,avant,apres,resultat,detail,cree_le').order('cree_le', { ascending: false }).limit(30),
    supabase.from('meta_comptes').select('id,nom,devise,etat').eq('lu', true),
    supabase.from('meta_internes').select('meta_campagne_id'),
    listerCampagnesMeta(),
    listerToutesCampagnes(),
    listerDemandes(),
    compterAds(),
    lireRythmes(supabase),
  ])
  const reglages = reglagesLus.data as { heure_point: number; par_email: boolean; droits: unknown } | null
  const droits = droitsDe(reglages?.droits)
  const regles = (reglesLues.data ?? []) as Regle[]
  const journal = (journalLu.data ?? []) as { id: string; origine: string; demande: string; cible: string; avant: string; apres: string; resultat: string; detail: string; cree_le: string }[]
  const comptes = (comptesLus.data ?? []) as { id: string; nom: string; devise: string; etat: number }[]
  const internes = new Set(((internesLus.data ?? []) as { meta_campagne_id: string }[]).map((x) => x.meta_campagne_id))

  // Le point du matin : ce qui compte aujourd'hui, le plus pressé d'abord.
  const points: Point[] = []
  for (const c of comptes)
    if (COMPTES_ETAT[c.etat]) {
      const [etq, quoi] = COMPTES_ETAT[c.etat]
      points.push({ etiquette: etq, titre: `« ${c.nom || c.id} » ${quoi}`, detail: `Compte act_${c.id}, en ${c.devise}. À régler sur Meta.`, lien: { href: `https://business.facebook.com/billing_hub/accounts/details?asset_id=${c.id}`, label: 'Voir le compte', externe: true } })
    }
  // Le rythme des budgets (ligne 6) : ceux qui finissent bientôt, pour demander le bon de commande suivant à temps, et ceux qui sont dépassés.
  const bientot = rythmes.lignes.filter((l) => l.r.etat === 'bientot')
  const depasses = rythmes.lignes.filter((l) => l.r.etat === 'depasse')
  const noms = <T extends { client: string; bc: string }>(liste: T[], dire: (l: T) => string) => `${liste.slice(0, 3).map((l) => `${l.client}, ${l.bc} : ${dire(l)}`).join(' ; ')}${liste.length > 3 ? '…' : ''}`
  if (bientot.length)
    points.push({
      etiquette: 'Budget',
      titre: `${bientot.length} budget${bientot.length > 1 ? 's finissent' : ' finit'} dans moins de ${rythmes.seuil} jours`,
      detail: `${noms(bientot, (l) => `fin prévue le ${dateFr(l.r.fin)}`)}. Demande le bon de commande suivant avant la coupure.`,
      lien: { href: '/media-planning', label: 'Voir le rythme' },
    })
  if (depasses.length)
    points.push({
      etiquette: 'Budget',
      titre: `${depasses.length} budget${depasses.length > 1 ? 's sont dépassés' : ' est dépassé'}`,
      detail: `${noms(depasses, (l) => `${usd(l.depense)} dépensés sur ${usd(l.budget)}`)}. Rien ne s’arrête tout seul : c’est toi qui arrêtes.`,
      lien: { href: '/media-planning', label: 'Voir le rythme' },
    })
  const libres = metas.filter((m) => m.diffuse && !m.plan && !internes.has(m.id))
  if (libres.length)
    points.push({
      etiquette: 'À relier',
      titre: `${libres.length} campagne${libres.length > 1 ? 's' : ''} sans bon de commande qui tourne${libres.length > 1 ? 'nt' : ''}`,
      detail: `${libres.slice(0, 2).map((m) => `« ${m.nom} »`).join(', ')}${libres.length > 2 ? '…' : ''} : leur dépense n’est comptée sur aucun client.`,
      lien: { href: '/media-buying?vue=non-attribuees', label: 'Attribuer' },
    })
  if (ads.brouillons) points.push({ etiquette: 'Brouillon', titre: `${ads.brouillons} brouillon${ads.brouillons > 1 ? 's' : ''} sur Meta à publier`, detail: 'Créés depuis le planning, ils ne diffusent pas encore.', lien: { href: '/media-buying?vue=brouillons', label: 'Voir les brouillons' } })
  const aTraiter = demandes.filter((d) => d.etat === 'envoyee')
  if (aTraiter.length) points.push({ etiquette: 'Demande', titre: `${aTraiter.length} demande${aTraiter.length > 1 ? 's' : ''} de campagne à traiter`, detail: aTraiter.slice(0, 3).map((d) => d.client_nom).join(', '), lien: { href: '/media-planning', label: 'Media planning' } })
  const enRetard = plans.filter((p) => p.etat === 'encours' && avancement(p).retard)
  if (enRetard.length) points.push({ etiquette: 'Retard', titre: `${enRetard.length} campagne${enRetard.length > 1 ? 's' : ''} en retard sur son objectif`, detail: enRetard.slice(0, 2).map((p) => p.nom).join(', '), lien: { href: '/media-planning?vue=suivie', label: 'Voir le suivi' } })
  const hier = new Date(Date.parse(`${aujourdhui()}T00:00:00Z`) - 86400000).toISOString()
  const declenchees = journal.filter((j) => j.origine === 'regle' && j.cree_le >= hier)
  if (declenchees.length) points.unshift({ etiquette: 'Règle', titre: `${declenchees.length} règle${declenchees.length > 1 ? 's' : ''} déclenchée${declenchees.length > 1 ? 's' : ''} depuis hier`, detail: declenchees.map((j) => `${j.demande} sur « ${j.cible} »`).join(' ; '), lien: { href: '#journal', label: 'Voir le journal' } })

  // Ce qu'il te propose.
  const sansAlerte = !regles.some((r) => r.genre === 'depense_jour')
  const paiements = comptes.filter((c) => c.etat === 3 || c.etat === 9)

  // L'essai d'une règle, si demandé.
  const essai = un('essai') && GENRES_REGLE.some((g) => g.cle === un('genre')) ? { genre: un('genre') as Regle['genre'], seuil: Number(un('seuil')), jours: Number(un('jours')) || 1, alors: (un('alors') === 'prevenir' ? 'prevenir' : 'pause') as Regle['alors'] } : null
  const essaiResultats = essai ? await essaiSurPasse(essai) : []

  const ok: Record<string, string> = { droits: 'Ses droits sont enregistrés.', reglages: 'Réglages enregistrés.', regle: 'Ta règle est active : il la vérifie à chaque lecture de Meta, toutes les heures.' }
  const maintenant = new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' })

  return (
    <>
      <header className="ligne entre" style={{ alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div className="pile" style={{ gap: 4 }}>
          <div className="ligne" style={{ gap: 12 }}>
            <TeteNigrou taille={44} />
            <h1 style={{ margin: 0 }}>Nigrou</h1>
            <span className="pastille ok">
              <Icone nom="coche" taille={14} />
              En marche
            </span>
          </div>
          <p className="sous" style={{ margin: 0 }}>Ton agent. Il relit tes comptes, te dit ce qui compte et exécute tes ordres sur Meta, dans les droits que tu règles. Rien sans ton oui, sauf tes règles.</p>
        </div>
      </header>
      {ok[un('ok')] && <Message genre="ok">{ok[un('ok')]}</Message>}
      {un('regle') === 'invalide' && <Message genre="erreur">Choisis le genre de règle et un seuil plus grand que zéro.</Message>}

      <section className="bloc" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="ligne entre" style={{ padding: '18px 20px 6px', flexWrap: 'wrap', gap: 8 }}>
          <h2>Le point du matin</h2>
          <span className="petit">
            {maintenant}, après lecture de {comptes.length} compte{comptes.length > 1 ? 's' : ''} pub et {metas.length} campagnes
          </span>
        </div>
        <p className="sous" style={{ padding: '0 20px 12px', margin: 0 }}>
          {points.length === 0 ? 'Rien d’urgent aujourd’hui.' : `${points.length} chose${points.length > 1 ? 's' : ''} à voir aujourd’hui, la plus pressée d’abord.`}
        </p>
        {points.map((p) => (
          <div key={p.titre} className="nigrou-point">
            <span>
              <span className="pastille attention">{p.etiquette}</span>
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="fort">{p.titre}</div>
              <div className="sous" style={{ overflowWrap: 'anywhere' }}>{p.detail}</div>
            </div>
            {p.lien &&
              (p.lien.externe ? (
                <a href={p.lien.href} target="_blank" rel="noreferrer" className={classeBouton()}>
                  {p.lien.label}
                </a>
              ) : (
                <Link href={p.lien.href} className={classeBouton()}>
                  {p.lien.label}
                </Link>
              ))}
          </div>
        ))}
      </section>

      {(sansAlerte || libres.length > 0 || paiements.length > 0) && (
        <section className="bloc pile">
          <h2>Ce qu’il te propose</h2>
          <div className="nigrou-propositions">
            {libres.length > 0 && (
              <div className="nigrou-proposition">
                <span className="pastille neutre">Dans Rubis</span>
                <span className="fort">Attribuer {libres.length} campagne{libres.length > 1 ? 's' : ''} sans bon de commande</span>
                <span className="sous">À un bon de commande, ou à toi si ce sont tes propres campagnes.</span>
                <Link href="/media-buying?vue=non-attribuees" className={classeBouton('principal')}>
                  Attribuer
                </Link>
              </div>
            )}
            {sansAlerte && (
              <form action={creerRegle} className="nigrou-proposition">
                <input type="hidden" name="genre" value="depense_jour" />
                <input type="hidden" name="seuil" value="20" />
                <input type="hidden" name="alors" value="pause" />
                <input type="hidden" name="nom" value="Dépense anormale" />
                <span className="pastille neutre">Dans Rubis</span>
                <span className="fort">Mettre l’alerte de dépense anormale</span>
                <span className="sous">Plus de 20 % du vrai budget d’une campagne en une journée : il la met en pause et te prévient.</span>
                <button type="submit" className={classeBouton('principal')}>
                  Accepter
                </button>
              </form>
            )}
            {paiements.map((c) => (
              <div key={c.id} className="nigrou-proposition">
                <span className="pastille neutre">Sur Meta, par toi</span>
                <span className="fort">Régler le paiement de « {c.nom || c.id} »</span>
                <span className="sous">Rubis ne peut rien payer ni rien changer au paiement sur Meta.</span>
                <a href={`https://business.facebook.com/billing_hub/accounts/details?asset_id=${c.id}`} target="_blank" rel="noreferrer" className={classeBouton()}>
                  Ouvrir chez Meta
                </a>
              </div>
            ))}
          </div>
          <Remarque>Rien ne part sans ton oui. Un paiement, c’est toujours toi.</Remarque>
        </section>
      )}

      <section className="bloc pile" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="ligne entre" style={{ padding: '18px 20px 0', flexWrap: 'wrap', gap: 8 }}>
          <h2>Pose-lui une question, ou donne-lui un ordre</h2>
          <span className="petit">Il répond avec tes chiffres, et dit d’où ils viennent</span>
        </div>
        <ConversationNigrou chemin="/nigrou" suggestions={['Quelle campagne coûte le plus par résultat ?', 'Combien j’ai dépensé ce mois-ci sur Meta ?', 'Quelles campagnes tournent sans bon de commande ?']} />
      </section>

      <section className="bloc pile" id="regles">
        <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2>Tes règles</h2>
          <span className="petit">Seule, une règle ne fait que mettre en pause ou te prévenir.</span>
        </div>
        {regles.length === 0 ? (
          <p className="sous">Aucune règle pour l’instant.</p>
        ) : (
          regles.map((r) => (
            <div key={r.id} className="nigrou-droit">
              <div style={{ minWidth: 0, flex: '1 1 320px' }}>
                <div className="fort">{r.nom}</div>
                <div className="sous">{phraseRegle(r)}</div>
              </div>
              <span className={`pastille ${r.active ? 'ok' : 'discret'}`}>{r.active ? (r.alors === 'pause' ? 'Agit tout seul' : 'Te prévient') : 'Coupée'}</span>
              <span className="petit">{r.declenchee_le ? `Déclenchée le ${dateFr(jourDe(r.declenchee_le))}` : 'Jamais déclenchée'}</span>
              <form action={basculerRegle}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className={classeBouton()}>
                  {r.active ? 'Couper' : 'Réactiver'}
                </button>
              </form>
              <form action={supprimerRegle}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className="lien petit" style={{ background: 'none', border: 0, cursor: 'pointer' }}>
                  Supprimer
                </button>
              </form>
            </div>
          ))
        )}
        <form className="pile" style={{ gap: 12, paddingTop: 8 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Écrire une règle</h3>
          <div className="ligne" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
            <div className="champ moyen">
              <label htmlFor="genre">Quand</label>
              <select id="genre" name="genre" className="choix" defaultValue={essai?.genre ?? 'depense_jour'}>
                {GENRES_REGLE.map((g) => (
                  <option key={g.cle} value={g.cle}>
                    {g.nom}
                  </option>
                ))}
              </select>
            </div>
            <div className="champ court">
              <label htmlFor="seuil">Seuil (% ou $)</label>
              <input id="seuil" name="seuil" inputMode="decimal" defaultValue={essai ? String(essai.seuil) : '20'} required />
            </div>
            <div className="champ court">
              <label htmlFor="jours">Sur (jours)</label>
              <input id="jours" name="jours" type="number" min={1} max={30} defaultValue={essai?.jours ?? 3} />
            </div>
            <div className="champ moyen">
              <label htmlFor="alors">Alors</label>
              <select id="alors" name="alors" className="choix" defaultValue={essai?.alors ?? 'pause'}>
                <option value="pause">Il met en pause, puis te prévient</option>
                <option value="prevenir">Il te prévient seulement</option>
              </select>
            </div>
            <div className="champ moyen">
              <label htmlFor="nom">Nom (facultatif)</label>
              <input id="nom" name="nom" maxLength={80} placeholder="Dépense anormale" />
            </div>
          </div>
          <p className="petit">Dépense anormale : le seuil est un pourcentage du vrai budget de la campagne (une journée). Dépense sans résultat et Résultat trop cher : le seuil est en dollars, sur le nombre de jours choisi.</p>
          {essai && (
            <div className="bloc pile" style={{ gap: 6, padding: 14, background: 'var(--surface-2)' }}>
              <span className="fort">Si elle avait existé, ces 30 derniers jours : {essaiResultats.length} déclenchement{essaiResultats.length > 1 ? 's' : ''}</span>
              <span className="sous">{phraseRegle(essai)}</span>
              {essaiResultats.slice(0, 8).map((d) => (
                <span key={`${d.campagne}${d.jour}`} className="petit">
                  {dateFr(d.jour)} · « {d.nom} » : {d.pourquoi}
                </span>
              ))}
            </div>
          )}
          <div className="ligne" style={{ gap: 10 }}>
            <button type="submit" formAction={essayerRegle} className={classeBouton()}>
              Essayer sur les 30 derniers jours
            </button>
            <button type="submit" formAction={creerRegle} className={classeBouton('principal')}>
              Activer la règle
            </button>
          </div>
          <Remarque>Il vérifie tes règles à chaque lecture de Meta, toutes les heures. Une règle ne monte jamais un budget et ne supprime rien.</Remarque>
        </form>
      </section>

      <section className="bloc pile" id="droits">
        <h2>Ce que Nigrou peut faire sur Meta</h2>
        <p className="sous" style={{ margin: 0 }}>
          Pour chaque action, tu choisis jusqu’où il va. <b>Toujours</b> : il le fait dès que tu le demandes. <b>Avec ta confirmation</b> : il te montre l’avant et l’après, tu confirmes. <b>Bloqué</b> : il refuse.
        </p>
        <form action={enregistrerDroits} className="pile" style={{ gap: 0 }}>
          {ACTIONS.map((a, i) => (
            <div key={a.cle}>
              {(i === 0 || ACTIONS[i - 1].groupe !== a.groupe) && <div className="petit" style={{ paddingTop: 14 }}>{a.groupe}</div>}
              <div className="nigrou-droit">
                <div style={{ minWidth: 0, flex: '1 1 300px' }}>
                  <div className="fort">{a.nom}</div>
                  <div className="sous">{a.aide}</div>
                </div>
                <div className="nigrou-niveaux" role="radiogroup" aria-label={a.nom}>
                  {NIVEAUX.map(([n, l]) => (
                    <label key={n} className={n === 'bloque' ? 'bloque' : undefined}>
                      <input type="radio" name={`droit_${a.cle}`} value={n} defaultChecked={droits[a.cle] === n} disabled={a.cle === 'datefin' && n !== 'bloque'} />
                      {l}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          ))}
          <div className="nigrou-droit">
            <div>
              <div className="fort">Payer ou ajouter des fonds</div>
              <div className="sous">Un paiement, c’est toujours toi.</div>
            </div>
            <span className="pastille discret">Jamais possible</span>
          </div>
          <div className="ligne" style={{ paddingTop: 14 }}>
            <button type="submit" className={classeBouton('principal')}>
              Enregistrer ses droits
            </button>
          </div>
        </form>
        <Remarque>Une date de fin ou une limite de diffusion reste toujours bloquée : c’est ta règle.</Remarque>
      </section>

      <section className="bloc pile" id="journal" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="ligne entre" style={{ padding: '18px 20px 6px', flexWrap: 'wrap', gap: 8 }}>
          <h2>Son journal</h2>
          <span className="petit">Chaque ordre, chaque règle déclenchée, et chaque refus</span>
        </div>
        {journal.length === 0 ? (
          <p className="sous" style={{ padding: '0 20px 18px' }}>Aucune action pour l’instant.</p>
        ) : (
          <div className="tableau" style={{ borderTop: '1px solid var(--filet)' }}>
            <table style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th scope="col">Quand</th>
                  <th scope="col">Ton ordre ou ta règle</th>
                  <th scope="col">Ce qui a changé sur Meta</th>
                  <th scope="col">Résultat</th>
                </tr>
              </thead>
              <tbody>
                {journal.map((j) => (
                  <tr key={j.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(j.cree_le).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' })}</td>
                    <td style={{ overflowWrap: 'anywhere' }}>{j.origine === 'regle' ? `Ta règle « ${j.demande} »` : `« ${j.demande} »`}</td>
                    <td style={{ overflowWrap: 'anywhere' }}>{j.resultat === 'fait' ? `${j.cible} : ${j.avant} › ${j.apres}` : j.cible ? `${j.cible} : rien` : 'Rien'}</td>
                    <td>
                      <span className={`pastille ${RESULTATS[j.resultat]?.[1] ?? 'neutre'}`}>{RESULTATS[j.resultat]?.[0] ?? j.resultat}</span>
                      {j.detail && j.resultat !== 'fait' && <div className="petit">{j.detail}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bloc pile" id="reglages">
        <h2>Réglages</h2>
        <form action={enregistrerReglagesNigrou} className="pile" style={{ gap: 12 }}>
          <dl className="coordonnees">
            <div>
              <dt>Nom</dt>
              <dd>Nigrou · visible par toi seul</dd>
            </div>
            <div>
              <dt>Point du matin</dt>
              <dd>
                <select name="heure_point" className="choix" defaultValue={String(reglages?.heure_point ?? 7)} aria-label="Heure du point du matin">
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {h} h 00
                    </option>
                  ))}
                </select>{' '}
                <span className="petit">heure d’Algérie</span>
              </dd>
            </div>
            <div>
              <dt>Te prévenir</dt>
              <dd>
                Dans Rubis, toujours.{' '}
                <label className="ligne" style={{ gap: 6, display: 'inline-flex' }}>
                  <input type="checkbox" name="par_email" defaultChecked={reglages?.par_email ?? false} /> Aussi par e-mail
                </label>
              </dd>
            </div>
            <div>
              <dt>Il lit</dt>
              <dd>Meta ({comptes.length} comptes pub), tes bons de commande, ton plan média</dd>
            </div>
            <div>
              <dt>IA</dt>
              <dd>{iaActive() ? <span className="pastille ok">Claude, clé dans les variables d’environnement</span> : <span className="pastille attention">Pas de clé d’IA : il comprend les ordres simples, pas les questions</span>}</dd>
            </div>
            <div>
              <dt>Dépense lue</dt>
              <dd>{enDollars(metas.reduce((s, m) => s + ((m.compte.devise === 'USD' ? m.totaux?.depense : m.totaux?.dollars) ?? 0), 0))} depuis le début, sur les comptes lus</dd>
            </div>
          </dl>
          <div>
            <button type="submit" className={classeBouton()}>
              Enregistrer
            </button>
          </div>
        </form>
      </section>
    </>
  )
}
