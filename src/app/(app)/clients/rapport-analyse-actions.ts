'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireClient } from '@/lib/donnees'
import { dossierRapport } from '@/lib/donnees-rapport-analyse'
import { iaActive } from '@/lib/ia'
import { coutUsd, type Dossier } from '@/lib/nigrou-analyse'
import { PARTIES, demanderAnalyseRapport, lireTexte, pourLeClient, reverifierRapport, tenirLesReglesRapport } from '@/lib/rapport-analyse'
import { periodeDe } from '@/lib/periodes'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

// Rapport : l'analyse et les recommandations (maquette validée par Ahmad le 27/12/2026). « Préparer l'analyse » et « Refaire
// le brouillon » : Rubis lit le rapport de la période, Nigrou écrit après la réponse (une à trois minutes), Rubis revérifie
// chaque nombre. « Valider pour le client » : le texte corrigé devient celui du client. Rien de ce que le navigateur envoie
// ne choisit les chiffres : la période et le client se relisent ici.

const champ = (f: FormData, nom: string) => String(f.get(nom) ?? '')

// Le retour sur l'onglet « Rapport » de la fiche, à la même période, sur la vue demandée.
function retour(client: string, f: FormData, vue: string, plus = '') {
  const p = new URLSearchParams({ onglet: 'rapport' })
  for (const k of ['periode', 'du', 'au']) if (champ(f, k)) p.set(k, champ(f, k).slice(0, 20))
  if (vue) p.set('vue', vue)
  return `/clients/${client}?${p.toString()}${plus}`
}

export async function preparerAnalyseRapport(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = champ(formData, 'client')
  const client = estIdentifiant(id) ? await lireClient(id) : null
  if (!client) redirect('/clients')
  if (!iaActive()) redirect(retour(client.id, formData, 'rapport', '&analyse=cle'))
  const jour = aujourdhui()
  const periode = periodeDe(champ(formData, 'periode'), champ(formData, 'du') || undefined, champ(formData, 'au') || undefined, jour)
  // Un brouillon de ce client s'écrit déjà (moins de six minutes) : on l'attend au lieu d'en payer un deuxième.
  const { data: encours } = await supabase.from('rapport_analyses').select('id').eq('client_id', client.id).eq('etat', 'attente').gt('cree_le', new Date(Date.now() - 6 * 60_000).toISOString()).limit(1)
  if ((encours ?? []).length > 0) redirect(retour(client.id, formData, 'analyse'))
  const lu = await dossierRapport(client, periode, jour)
  if ('probleme' in lu) redirect(retour(client.id, formData, 'rapport', `&analyse=${encodeURIComponent(lu.probleme.slice(0, 160))}`))
  const { data: ligne, error } = await supabase
    .from('rapport_analyses')
    .insert({ client_id: client.id, du: periode.depuis, au: periode.jusqua, etat: 'attente', dossier: lu.dossier, brouillon: { parties: [], recos: [], test: [], ...lu.tete } })
    .select('id')
    .single()
  if (error || !ligne) redirect(retour(client.id, formData, 'rapport', '&analyse=table'))
  const nouvelle = String((ligne as { id: string }).id)
  // Les anciens brouillons non validés de la même période se retirent : il n'en reste qu'un à relire.
  let vieux = supabase.from('rapport_analyses').delete().eq('client_id', client.id).eq('au', periode.jusqua).is('valide_le', null).neq('id', nouvelle).neq('etat', 'attente')
  vieux = periode.depuis ? vieux.eq('du', periode.depuis) : vieux.is('du', null)
  await vieux
  ecrireEnFond(supabase, moi, nouvelle, lu.titre, lu.dossier, lu.tete)
  revalidatePath(`/clients/${client.id}`)
  redirect(retour(client.id, formData, 'analyse'))
}

function ecrireEnFond(supabase: Awaited<ReturnType<typeof utilisateur>>['supabase'], moi: string, id: string, titre: string, dossier: Dossier, tete: { tuiles: unknown; cout_moyen: unknown }) {
  after(async () => {
    // La session du navigateur peut expirer pendant que Nigrou écrit : le résultat s'écrit avec la clé du serveur quand elle existe.
    const base = adminPret() ? adminClient() : supabase
    const finir = (champs: Record<string, unknown>) =>
      base
        .from('rapport_analyses')
        .update({ ...champs, finie_le: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', moi)
        .then(() => null, () => null)
    try {
      const r = await demanderAnalyseRapport(titre, dossier)
      if (!r.ok) await finir({ etat: 'erreur', erreur: r.erreur.slice(0, 500) })
      else {
        const texte = reverifierRapport(tenirLesReglesRapport(lireTexte({ ...r.texte, ...tete }), dossier), dossier)
        await finir({ etat: 'faite', brouillon: texte, modele: r.modele, jetons_entree: r.entree, jetons_sortie: r.sortie, cout_usd: coutUsd(r.modele, r.entree, r.sortie) })
      }
    } catch {
      await finir({ etat: 'erreur', erreur: 'Le brouillon s’est arrêté sur une erreur. Réessaie.' })
    }
  })
}

// « Valider pour le client » : les cases de la page, relues ici. Une partie ou une recommandation vidée se retire ; une audience
// sans nom ou sans budget aussi. Les chiffres de tête restent ceux que Rubis a calculés.
export async function validerAnalyseRapport(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = champ(formData, 'id')
  const client = champ(formData, 'client')
  if (!estIdentifiant(id) || !estIdentifiant(client)) redirect('/clients')
  const { data } = await supabase.from('rapport_analyses').select('id,client_id,etat,dossier,brouillon').eq('id', id).eq('client_id', client).maybeSingle()
  const a = data as { id: string; client_id: string; etat: string; dossier: Dossier; brouillon: unknown } | null
  if (!a || a.etat !== 'faite') redirect(retour(client, formData, 'analyse', '&analyse=introuvable'))
  const brouillon = lireTexte(a.brouillon)
  const parties = PARTIES.flatMap(([cle]) => (formData.has(`titre_${cle}`) ? [{ cle, titre: champ(formData, `titre_${cle}`), detail: champ(formData, `detail_${cle}`) }] : []))
  const recos = Array.from({ length: 5 }, (_, i) => ({ titre: champ(formData, `reco_titre_${i}`), pourquoi: champ(formData, `reco_pourquoi_${i}`) }))
  const test = Array.from({ length: 3 }, (_, i) => ({ nom: champ(formData, `aud_nom_${i}`), plateforme: champ(formData, `aud_plateforme_${i}`), budget: champ(formData, `aud_budget_${i}`) }))
  const texte = lireTexte({ parties, recos, test, tuiles: brouillon.tuiles, cout_moyen: brouillon.cout_moyen })
  if (texte.parties.length === 0 && texte.recos.length === 0) redirect(retour(client, formData, 'analyse', '&analyse=vide'))
  const { error } = await supabase.from('rapport_analyses').update({ texte: pourLeClient(texte), valide_le: new Date().toISOString() }).eq('id', a.id)
  if (error) redirect(retour(client, formData, 'analyse', '&analyse=table'))
  revalidatePath(`/clients/${client}`)
  redirect(retour(client, formData, 'analyse', '&analyse=valide'))
}
