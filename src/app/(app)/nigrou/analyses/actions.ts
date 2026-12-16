'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { preparerAnalyses, type Perimetre } from '@/lib/donnees-analyses'
import { iaActive } from '@/lib/nigrou'
import { coutUsd, demanderAnalyse, reverifier, tenirLesRegles, type Dossier } from '@/lib/nigrou-analyse'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

// Nigrou analyste (maquette validée le 16/12/2026). Le périmètre est relu ici, côté serveur : rien de ce que le navigateur
// envoie ne choisit les campagnes. La base calcule le dossier, l'IA écrit, Rubis revérifie chaque nombre.
// L'IA met une à trois minutes : elle tourne après la réponse, et la page de l'analyse se relit toute seule jusqu'à la fin.

type Base = Awaited<ReturnType<typeof utilisateur>>['supabase']
type Lancee = { id: string; perimetre: Perimetre; dossier: Dossier }

// Une analyse de ce périmètre tourne déjà (moins de six minutes) : on y retourne au lieu d'en payer une deuxième.
async function enCours(supabase: Base, cles: string[]): Promise<Map<string, string>> {
  const { data } = await supabase.from('nigrou_analyses').select('id,cle').eq('etat', 'attente').in('cle', cles).gt('cree_le', new Date(Date.now() - 6 * 60_000).toISOString())
  return new Map(((data ?? []) as { id: string; cle: string }[]).map((l) => [l.cle, l.id]))
}

function analyserEnFond(supabase: Base, moi: string, lancees: Lancee[]) {
  after(async () => {
    // La session du navigateur peut expirer pendant l'analyse : le résultat s'écrit avec la clé du serveur quand elle existe.
    const base = adminPret() ? adminClient() : supabase
    const finir = (id: string, champs: Record<string, unknown>) =>
      base
        .from('nigrou_analyses')
        .update({ ...champs, finie_le: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', moi)
        .then(() => null, () => null)
    let i = 0
    const suivante = async (): Promise<void> => {
      const l = lancees[i++]
      if (!l) return
      const p = l.perimetre
      try {
        const r = await demanderAnalyse(`${p.titre} · ${p.sous} · ${p.campagnes.length} campagne${p.campagnes.length > 1 ? 's' : ''}`, l.dossier)
        if (!r.ok) await finir(l.id, { etat: 'erreur', erreur: r.erreur.slice(0, 500) })
        else {
          const connus = (`${p.titre} ${p.sous}`.match(/\d+/g) ?? []).map(Number)
          await finir(l.id, { etat: 'faite', resultat: reverifier(tenirLesRegles(r.resultat, l.dossier), l.dossier, connus), modele: r.modele, jetons_entree: r.entree, jetons_sortie: r.sortie, cout_usd: coutUsd(r.modele, r.entree, r.sortie) })
        }
      } catch {
        await finir(l.id, { etat: 'erreur', erreur: 'L’analyse s’est arrêtée sur une erreur. Réessaie.' })
      }
      return suivante()
    }
    // Deux à la fois : assez pour ne pas attendre, pas assez pour que l'IA refuse.
    await Promise.all([suivante(), suivante()])
  })
}

async function inscrire(supabase: Base, prets: { perimetre: Perimetre; dossier: Dossier }[]): Promise<Lancee[] | null> {
  if (prets.length === 0) return []
  const { data, error } = await supabase
    .from('nigrou_analyses')
    .insert(prets.map(({ perimetre: p, dossier }) => ({ cle: p.cle, client_id: p.client_id, budget_id: p.budget_id, titre: p.titre.slice(0, 200), sous: p.sous.slice(0, 300), campagnes: p.campagnes, etat: 'attente', dossier })))
    .select('id,cle')
  if (error || !data) return null
  const ids = new Map((data as { id: string; cle: string }[]).map((l) => [l.cle, l.id]))
  return prets.flatMap((x) => (ids.get(x.perimetre.cle) ? [{ id: ids.get(x.perimetre.cle) as string, ...x }] : []))
}

// « Analyser » ou « Refaire l'analyse » : un périmètre.
export async function lancerAnalyse(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  if (!iaActive()) redirect('/nigrou/analyses?probleme=cle')
  const cle = String(formData.get('cle') ?? '').slice(0, 160)
  const deja = (await enCours(supabase, [cle])).get(cle)
  if (deja) redirect(`/nigrou/analyses/${deja}`)
  const [pret] = await preparerAnalyses([cle])
  if (!pret) redirect('/nigrou/analyses?probleme=perimetre')
  const dossier = pret.dossier
  if (!dossier) redirect('/nigrou/analyses?probleme=dossier')
  const lancees = await inscrire(supabase, [{ perimetre: pret.perimetre, dossier }])
  if (!lancees || lancees.length === 0) redirect('/nigrou/analyses?probleme=table')
  analyserEnFond(supabase, moi, lancees)
  revalidatePath('/nigrou/analyses')
  redirect(`/nigrou/analyses/${lancees[0].id}`)
}

// « Refaire toutes les analyses » : tous les périmètres de la liste, sauf ceux qui tournent déjà.
export async function lancerToutes() {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  if (!iaActive()) redirect('/nigrou/analyses?probleme=cle')
  const prets = await preparerAnalyses('toutes')
  const deja = await enCours(supabase, prets.map((x) => x.perimetre.cle))
  const aLancer = prets.flatMap((x) => (x.dossier && !deja.has(x.perimetre.cle) ? [{ perimetre: x.perimetre, dossier: x.dossier }] : []))
  const lancees = await inscrire(supabase, aLancer)
  if (!lancees) redirect('/nigrou/analyses?probleme=table')
  if (lancees.length > 0) analyserEnFond(supabase, moi, lancees)
  revalidatePath('/nigrou/analyses')
  redirect('/nigrou/analyses')
}
