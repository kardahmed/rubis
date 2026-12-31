import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AvanceBudget } from '@/components/AvanceBudget'
import { Pastille } from '@/components/pastilles'
import { TableauPlanMeta, type LignePlan, type OngletPlan } from '@/components/TableauPlanMeta'
import { lirePlanMeta, type ChiffresMeta } from '@/lib/donnees-plan-meta'
import { lireResultatsReels } from '@/lib/donnees-resultats'
import { ResultatsReels } from '@/components/ResultatsReels'
import { decimal } from '@/lib/meta-libelles'
import { nomAd, nomAdSet } from '@/lib/ads'
import { Ecart, Remarque, compteDe, coutDe, resultatsDe, structure } from '@/components/plan'
import { terminerBudget } from '@/app/(app)/ads/actions'
import { Entete, Icone, LienBouton, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { ETATS_CAMPAGNE, avancement, coutReel, nomCout, nomTrimestre, trimestreDe, trouverObjectif } from '@/lib/ads'
import { ETATS_BUDGET, calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { listerComptesMetaRelies } from '@/lib/donnees-meta'
import { lireBudget, lireClient, lirePlanDuBudget, listerCampagnes, listerComptesPub } from '@/lib/donnees'
import { da, nombre, taux, usd } from '@/lib/format'
import { lienTiktokDuPlan } from '@/lib/tiktok-libelles'

export const metadata: Metadata = { title: 'Plan média' }

// Mon plan média : les campagnes liées à un budget (bon de commande ou budget payé d'avance).
// Elles s'ajoutent après sa création, une par une. Rien de cette page n'est montré au client.
export default async function PlanMedia({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget: budgetId } = await params
  const [client, budget, campagnes, comptes, planAgence, comptesMeta] = await Promise.all([lireClient(id), lireBudget(budgetId), listerCampagnes(budgetId), listerComptesPub(), lirePlanDuBudget(budgetId), listerComptesMetaRelies()])
  // Le vrai compte chez Meta de chaque compte pub de Rubis, quand il est relié et lu.
  const metaDe = (compteId: string) => comptesMeta.find((m) => m.compte_pub_id === compteId)
  const planMeta = await lirePlanMeta(campagnes)
  if (!client || !budget || budget.client_id !== client.id) notFound()
  // Les résultats réels (ligne 8) : dès que le budget a une campagne, ou qu'un mois est saisi.
  const reels = campagnes.length > 0 ? await lireResultatsReels(budget.id) : null
  const saisir = `/clients/${client.id}/budgets/${budget.id}/resultats`
  // Un bon de commande créé par le client n'a pas de plan tant que je ne l'ai pas accepté.
  if (budget.etat === 'attente' || budget.etat === 'refuse') notFound()
  const avance = budget.genre === 'avance'
  const calcul = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const reparti = Math.round(campagnes.reduce((s, c) => s + c.budget_usd, 0) * 100) / 100
  const reste = Math.round((calcul.dollars - reparti) * 100) / 100
  // Reste à dépenser (audit du 30/12/2026) : le vrai budget moins ce qui est vraiment dépensé ; un brouillon ne dépense rien.
  const depenseTotale = Math.round(campagnes.reduce((s, c) => s + (c.etat === 'alancer' ? 0 : avancement(c).depense), 0) * 100) / 100
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
  const ouvert = budget.etat === 'ouvert'
  // Un budget se termine quand toutes ses campagnes sont arrêtées.
  const terminable = ouvert && campagnes.length > 0 && campagnes.every((c) => c.etat === 'terminee')

  const chiffres: Chiffre[] = [
    { label: avance ? 'Budget payé d’avance' : 'Budget du bon de commande', valeur: da(budget.budget), note: `Commission ${taux(budget.commission_pct)} % en plus` },
    { label: 'Vrai budget pub', valeur: usd(calcul.dollars), note: `${da(calcul.vrai)}, au taux de ${taux(calcul.toutCompris)} DA` },
    { label: 'Reste à dépenser', valeur: usd(Math.round((calcul.dollars - depenseTotale) * 100) / 100), note: `${usd(depenseTotale)} dépensés` },
    { label: 'Reste à répartir', valeur: usd(reste), note: campagnes.length ? `${usd(reparti)} déjà répartis sur ${pluriel(campagnes.length, 'campagne')}` : 'Aucune campagne pour l’instant' },
  ]

  // Les lignes du tableau, comme le gestionnaire de pubs : les chiffres de Meta quand la ligne y est, sinon ceux prévus par Rubis.
  const quand = (iso: string | null) => {
    if (!iso) return { dit: '—' }
    const d = new Date(iso)
    const jours = Math.round((Date.parse(`${aujourdhui()}T00:00:00Z`) - Date.parse(`${jourDe(iso)}T00:00:00Z`)) / 86400000)
    return {
      dit: d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }),
      dessous: jours <= 0 ? 'aujourd’hui' : jours === 1 ? 'hier' : `il y a ${jours} jours`,
    }
  }
  const vide = { dit: '—' }
  const chiffresMeta = (m: ChiffresMeta | undefined) =>
    m
      ? {
          resultats: m.resultats !== null ? { dit: nombre(m.resultats), dessous: m.resultatsNom } : vide,
          cout: m.cout ?? vide,
          budget: m.budget ?? vide,
          depense: m.depense ?? vide,
          impressions: m.impressions ? nombre(m.impressions) : '—',
          couverture: m.couverture ? nombre(m.couverture) : '—',
          repetition: m.repetition ? decimal(m.repetition) : '—',
          fin: m.fin ? dateFr(jourDe(m.fin)) : 'Continue',
          modifie: quand(m.modifie),
        }
      : null
  const editeur = (q: string) => `/clients/${client.id}/budgets/${budget.id}/editeur?${q}`
  // Le coût réel d'une campagne suivie hors Meta (résultats importés ou entrés à la main) : « CPM 0,0659 $ », « 0,89 $ par appel ».
  const reelDe = (c: (typeof campagnes)[number], suivi: { depense: number; resultat: number }) => {
    const reel = c.meta_campagne_id ? null : coutReel(suivi.depense, suivi.resultat, c.cpm)
    return reel === null ? null : { dit: nomCout(reel, trouverObjectif(c.objectif)), dessous: 'réel' }
  }
  const lignesCampagnes: LignePlan[] = campagnes.map((c) => {
    const m = c.meta_campagne_id ? planMeta.campagnes.get(c.meta_campagne_id) : undefined
    const suivi = avancement(c)
    const surMeta = !!(m && c.meta_publiee_le)
    const cm = chiffresMeta(m)
    const compte = metaDe(c.compte_id)?.nom ?? compteDe(comptes, c.compte_id)?.nom ?? ''
    return {
      id: c.id,
      allume: m ? m.allume : null,
      basculer: surMeta && c.etat !== 'terminee' ? `/plan/actions?id=${c.id}` : null,
      nom: c.nom,
      lien: editeur(`campagne=${c.id}`),
      sous: [...(c.nom_plateforme ? [c.nom_plateforme] : []), [c.plateforme, c.objectif, c.zone].filter(Boolean).join(' · '), `${structure(c)}${compte ? ` · ${compte}` : ''}`],
      liens: [
        ...(c.plateforme === 'Meta'
          ? [c.meta_campagne_id ? (c.meta_publiee_le ? { label: 'Voir dans Meta', href: `/campagnes/meta/${c.meta_campagne_id}` } : { label: 'Publier sur Meta', href: `/campagnes/envoyer/${c.id}` }) : { label: 'Envoyer à Meta', href: `/campagnes/envoyer/${c.id}` }]
          : []),
        // TikTok : envoyée par Rubis et pas publiée, elle attend en brouillon ; reliée à la main ou publiée, elle est sur TikTok.
        ...(c.plateforme === 'TikTok' ? [lienTiktokDuPlan(c)] : []),
        { label: 'Modifier', href: editeur(`campagne=${c.id}`) },
        ...(c.etat !== 'terminee' ? [{ label: 'Actions', href: `/plan/actions?id=${c.id}` }] : []),
        ...(c.passee && ouvert ? [{ label: 'Retirer', href: `/plan/actions?id=${c.id}` }] : []),
      ],
      // Terminée dans Rubis : c'est ce que dit le plan, même si Meta la dit seulement « en pause ».
      diffusion:
        c.etat === 'terminee'
          ? { label: ETATS_CAMPAGNE.terminee, ton: 'discret' }
          : m && c.meta_publiee_le
            ? m.diffusion
            : m
              ? { label: 'Brouillon sur Meta', ton: 'attention' }
              : c.tiktok_envoyee_le && !c.tiktok_publiee_le
                ? { label: 'Brouillon sur TikTok', ton: 'attention' }
                : { label: ETATS_CAMPAGNE[c.etat] ?? c.etat, ton: c.etat === 'encours' ? 'ok' : 'neutre' },
      resultats: cm && m?.resultats !== null ? cm.resultats : c.etat === 'alancer' ? vide : { dit: nombre(suivi.resultat), dessous: resultatsDe(c) },
      cout: cm && m?.cout ? cm.cout : reelDe(c, suivi) ?? { dit: '—', dessous: `${coutDe(c)} prévu` },
      budget: cm && m?.budget ? cm.budget : { dit: usd(c.budget_usd), dessous: 'Au total, prévu' },
      depense: cm && m?.depense ? cm.depense : c.etat === 'alancer' ? vide : { dit: usd(suivi.depense) },
      impressions: cm?.impressions ?? '—',
      couverture: cm?.couverture ?? '—',
      repetition: cm?.repetition ?? '—',
      // Une campagne terminée a fini le jour où elle s'est arrêtée.
      fin: c.etat === 'terminee' && (c.arretee_le ?? c.fin) ? dateFr((c.arretee_le ?? c.fin) as string) : 'Continue',
      modifie: cm?.modifie ?? vide,
      // Une campagne hors plan n'a pas d'objectif.
      objectif: c.objectif_calcule > 0 ? { dit: nombre(c.objectif_calcule), dessous: resultatsDe(c) } : vide,
      ecart: c.etat === 'alancer' ? <span className="sous">—</span> : <Ecart resultat={suivi.resultat} objectif={c.objectif_calcule} retard={suivi.retard} />,
    }
  })
  const lignesAdsets: LignePlan[] = campagnes.flatMap((c) =>
    c.adsets.map((a) => {
      const m = a.meta_adset_id ? planMeta.adsets.get(a.meta_adset_id) : undefined
      const cm = chiffresMeta(m)
      return {
        id: a.id,
        allume: m ? m.allume : null,
        basculer: null,
        nom: nomAdSet(c.nom, a.ordre),
        lien: editeur(`campagne=${c.id}&adset=${a.id}`),
        parent: c.id,
        sous: [`${a.ciblage || 'Ciblage à régler'} · ${a.ads.length} ad${a.ads.length > 1 ? 's' : ''}`],
        liens: c.etat !== 'terminee' ? [{ label: 'Dupliquer', href: `/plan/copies?campagne=${c.id}&adset=${a.id}` }] : [],
        diffusion: m ? m.diffusion : a.meta_adset_id ? { label: 'Créé sur Meta, en pause', ton: 'attention' } : { label: c.meta_campagne_id ? 'Pas encore sur Meta' : ETATS_CAMPAGNE[c.etat] ?? c.etat, ton: 'neutre' },
        resultats: cm?.resultats ?? vide,
        cout: cm?.cout ?? vide,
        budget: cm && m?.budget ? cm.budget : c.mode === 'abo' ? { dit: usd(a.budget_usd ?? 0), dessous: 'Au total, prévu' } : { dit: 'Sur la campagne' },
        depense: cm?.depense ?? vide,
        impressions: cm?.impressions ?? '—',
        couverture: cm?.couverture ?? '—',
        repetition: cm?.repetition ?? '—',
        fin: 'Continue',
        modifie: cm?.modifie ?? vide,
        objectif: c.mode === 'abo' ? { dit: nombre(a.objectif_calcule ?? 0), dessous: resultatsDe(c) } : { dit: 'Sur la campagne' },
        ecart: <span className="sous">—</span>,
      }
    }),
  )
  const lignesAds: LignePlan[] = campagnes.flatMap((c) =>
    c.adsets.flatMap((a) =>
      a.ads.map((x) => {
        const m = x.meta_ad_id ? planMeta.ads.get(x.meta_ad_id) : undefined
        const cm = chiffresMeta(m)
        return {
          id: x.id,
          allume: m ? m.allume : null,
          basculer: null,
          nom: nomAd(c.nom, a.ordre, x.ordre),
          lien: editeur(`campagne=${c.id}&ad=${x.id}`),
          parent: c.id,
          parentAdset: a.id,
          sous: [x.meta_media ? x.meta_media.nom : x.drive_url ? 'Créatif dans Drive' : 'Créatif à fournir', x.creatif === 'valide' ? 'Créatif validé' : x.creatif === 'recu' ? 'Créatif reçu' : 'Créatif à fournir'],
          liens: c.etat !== 'terminee' ? [{ label: 'Dupliquer', href: `/plan/copies?campagne=${c.id}&ad=${x.id}` }] : [],
          diffusion: m ? m.diffusion : x.meta_ad_id ? { label: 'Créée sur Meta, en pause', ton: 'attention' } : { label: c.meta_campagne_id ? 'Pas encore sur Meta' : ETATS_CAMPAGNE[c.etat] ?? c.etat, ton: 'neutre' },
          resultats: cm?.resultats ?? (x.resultat ? { dit: nombre(x.resultat) } : vide),
          cout: cm?.cout ?? vide,
          budget: { dit: '—' },
          depense: cm?.depense ?? (x.depense_usd ? { dit: usd(x.depense_usd) } : vide),
          impressions: cm?.impressions ?? '—',
          couverture: cm?.couverture ?? '—',
          repetition: cm?.repetition ?? '—',
          fin: '—',
          modifie: cm?.modifie ?? vide,
          objectif: vide,
          ecart: <span className="sous">—</span>,
        }
      }),
    ),
  )
  const totalResultats = campagnes.reduce((s, c) => s + (c.etat === 'alancer' ? 0 : avancement(c).resultat), 0)
  const totalDepense = campagnes.reduce((s, c) => s + (c.etat === 'alancer' ? 0 : avancement(c).depense), 0)
  const totalImpr = campagnes.reduce((s, c) => s + (c.meta_campagne_id ? (planMeta.campagnes.get(c.meta_campagne_id)?.impressions ?? 0) : 0), 0)
  const memeResultat = new Set(campagnes.map((c) => resultatsDe(c))).size === 1
  const onglets: OngletPlan[] = [
    {
      cle: 'campagnes',
      nom: 'Campagnes',
      lignes: lignesCampagnes,
      total: {
        label: `Résultats de ${pluriel(campagnes.length, 'campagne')}`,
        resultats: memeResultat && totalResultats ? { dit: nombre(totalResultats), dessous: resultatsDe(campagnes[0]) } : { dit: '—', dessous: memeResultat ? '' : 'Résultats différents' },
        cout: memeResultat && totalResultats > 0 && totalDepense > 0 ? { dit: usd(totalDepense / totalResultats), dessous: 'Par résultat' } : vide,
        depense: totalDepense ? { dit: usd(totalDepense), dessous: 'Total dépensé' } : vide,
        impressions: totalImpr ? { dit: nombre(totalImpr), dessous: 'Total' } : vide,
        // La couverture ne s'additionne pas d'une campagne à l'autre : une même personne peut en voir plusieurs. Comme Meta,
        // la ligne de total ne l'écrit pas, ni la répétition qui en découle (corrigé le 17/12/2026).
        couverture: vide,
        repetition: vide,
        objectif: memeResultat ? { dit: nombre(campagnes.reduce((s, c) => s + c.objectif_calcule, 0)), dessous: 'au total' } : vide,
      },
    },
    { cle: 'adsets', nom: 'Ad sets', lignes: lignesAdsets, total: null },
    { cle: 'ads', nom: 'Ads', lignes: lignesAds, total: null },
  ]

  return (
    <>
      <Entete
        retour={{ href: `/clients/${client.id}`, label: client.nom }}
        titre="Plan média"
        etiquette={
          !ouvert ? (
            <Pastille genre="discret" icone={budget.etat === 'termine' ? 'coche' : 'horloge'}>
              {ETATS_BUDGET[budget.etat]}
            </Pastille>
          ) : avance ? (
            <Pastille genre="neutre" icone="coche">
              Payé d’avance
            </Pastille>
          ) : undefined
        }
        sous={`${nomBudget(budget)}, ${client.nom}. Coûts du ${nomTrimestre(trimestreDe(aujourdhui()))}.`}
        actions={
          <>
            {ouvert && (
              <LienBouton href={`/plan/campagne?budget=${budget.id}`} genre="principal" icone="plus">
                Ajouter une campagne
              </LienBouton>
            )}
            {budget.etat === 'termine' && (
              <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/bilan`} genre="principal">
                Bilan
              </LienBouton>
            )}
            {terminable && (
              <form action={terminerBudget}>
                <input type="hidden" name="id" value={budget.id} />
                <button type="submit" className={classeBouton()}>
                  <span>Terminer ce {avance ? 'budget' : 'bon de commande'}</span>
                </button>
              </form>
            )}
            {reels && (
              <LienBouton href={saisir} icone="plus">
                Saisir les résultats du mois
              </LienBouton>
            )}
            <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/rentabilite`}>Rentabilité</LienBouton>
            {client.agence_id && <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/historique`}>Historique</LienBouton>}
            {campagnes.length > 0 && (
              <LienBouton href={`/plan/dupliquer?budget=${budget.id}`} icone="copier">
                Dupliquer ce plan
              </LienBouton>
            )}
          </>
        }
      />
      {planAgence && planAgence.etat === 'envoye' && campagnes.length === 0 && (
        <div className="ligne entre bloc" style={{ padding: '14px 18px' }}>
          <p className="sous">L’agence a envoyé son plan média pour ce bon de commande{planAgence.envoye_le ? ` le ${dateFr(jourDe(planAgence.envoye_le))}` : ''} : il attend ta vérification.</p>
          <LienBouton href={`/a-valider/plan/${planAgence.id}`} genre="principal">
            Vérifier le plan
          </LienBouton>
        </div>
      )}
      {planAgence && (planAgence.etat === 'brouillon' || planAgence.etat === 'refuse') && campagnes.length === 0 && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>{planAgence.etat === 'refuse' ? 'Tu as refusé le plan de l’agence : elle le corrige, puis elle le renvoie.' : 'L’agence prépare le plan média de ce bon de commande.'}</span>
        </p>
      )}
      <Tuiles chiffres={chiffres} />
      <AvanceBudget budgetId={budget.id} />
      <section className="pile">
        <div className="ligne entre">
          <h2>Campagnes liées à ce {avance ? 'budget' : 'bon de commande'}</h2>
          <div className="ligne">
            {/* Une campagne qui a tourné sans passer par Rubis, hors Meta (TikTok, Snapchat, Google…). */}
            {ouvert && <LienBouton href={`/plan/passee?budget=${budget.id}`}>Ajouter une campagne déjà terminée</LienBouton>}
            {campagnes.length > 0 && <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/detail`}>Voir les ad sets et les ads</LienBouton>}
          </div>
        </div>
        {campagnes.length === 0 ? (
          <p className="sous">Aucune campagne pour l’instant. Tu les lies une par une, avec « Ajouter une campagne ».</p>
        ) : (
          <TableauPlanMeta onglets={onglets} note="Chiffres lus chez Meta toutes les heures." />
        )}
      </section>
      {reels && <ResultatsReels r={reels} saisir={saisir} />}
      <Remarque>
        Tu lies les campagnes après la création du {avance ? 'budget' : 'bon de commande'}, une par une. L’objectif et les dates se fixent ici, campagne par campagne.
      </Remarque>
      <Remarque>Chaque campagne a son mode de budget. CBO : le budget est sur la campagne. ABO : il est sur chaque ad set, et la campagne fait le total.</Remarque>
      <Remarque>
        Le nom d’une campagne se compose tout seul : client, numéro {avance ? 'de la facture d’avance' : 'du bon de commande'}, date, plateforme, objectif et numéro d’ordre. Les UTM se
        remplissent à partir de ce nom.
      </Remarque>
      <Remarque>Le coût de la période vient de tes réglages, par compte et par objectif. Change le compte d’une campagne : son objectif calculé se recalcule.</Remarque>
      <Remarque>Le total des campagnes ne dépasse jamais le vrai budget pub de ce {avance ? 'budget' : 'bon de commande'}.</Remarque>
      <Remarque>
        Une campagne ne se lance pas sans créatif validé. Une fois lancée, ses dates ne changent plus : pour d’autres dates, tu l’arrêtes et tu la relances depuis « Actions ».
      </Remarque>
      <Remarque>Le résultat et le dépensé viennent de l’import des résultats. En rouge : le résultat avance moins vite que le budget.</Remarque>
    </>
  )
}
