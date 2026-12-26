'use server'

import { revalidatePath } from 'next/cache'
import { colonnesValables, formuleComplete, lireFormule, type FormatIndicateur, type Indicateur } from '@/lib/colonnes'
import { TABLES_COLONNES, type PlateformeColonnes } from '@/lib/donnees-colonnes'
import { clePropre, largeurPropre, lireLargeurs } from '@/lib/largeurs'
import { jetonMeta } from '@/lib/donnees-meta'
import { jetonTiktok } from '@/lib/donnees-tiktok'
import { ErreurMeta, apercuPubMeta, phraseErreurMeta } from '@/lib/meta-api'
import { metaPret } from '@/lib/meta-cle'
import { diffusionMeta } from '@/lib/meta-libelles'
import { TABLE_PILOTE, basculerChezMeta, rangerEtat, type NiveauPilote } from '@/lib/piloter-meta'
import { TABLE_TIKTOK, basculerChezTiktok, rangerEtatTiktok, supprimeChezTiktok, type NiveauTiktok } from '@/lib/piloter-tiktok'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { ErreurTiktok } from '@/lib/tiktok-api'
import { diffusionTiktok } from '@/lib/tiktok-envoi'

export type ApercuPub = { src: string; largeur: number; hauteur: number } | { probleme: string }

// Le créatif d'une pub « en grand » : l'aperçu que Meta donne de la pub, telle qu'elle passe dans le fil d'un téléphone.
// Rien n'est gardé : l'adresse de l'aperçu ne vaut que quelques heures, elle est redemandée à chaque ouverture.
export async function apercuPub(ad: string): Promise<ApercuPub> {
  if (!/^\d{1,32}$/.test(ad)) return { probleme: 'Pub inconnue.' }
  const { supabase, id } = await utilisateur()
  if (!id) return { probleme: 'Reconnecte-toi à Rubis.' }
  // La pub est bien une des miennes : la base ne montre que mes lignes.
  const { data } = await supabase.from('meta_ads').select('id').eq('id', ad).maybeSingle()
  if (!data) return { probleme: 'Pub inconnue.' }
  if (!metaPret() || !adminPret()) return { probleme: 'Meta n’est pas relié à Rubis.' }
  const jeton = await jetonMeta(id)
  if (!jeton) return { probleme: 'Meta a fermé la connexion. Reconnecte Meta dans Mes informations.' }
  try {
    return (await apercuPubMeta(jeton, ad)) ?? { probleme: 'Meta ne donne pas d’aperçu pour cette pub.' }
  } catch (e) {
    return { probleme: phraseErreurMeta(e) }
  }
}

// ---------- Colonnes (ligne 2, maquettes validées le 15/12/2026) ----------

type Fait = { ok: true } | { probleme: string }
const REFUS = 'Rubis n’a pas pu enregistrer. Réessaie.'

async function moi() {
  const { supabase, id } = await utilisateur()
  return id ? { supabase, id } : null
}
// Meta, ou l'onglet TikTok (lot E, maquette validée le 25/12/2026) : ses propres tables, ses propres colonnes. Ce qui vient du
// navigateur et n'est pas « tiktok » est Meta.
const plateformeDe = (x: unknown): PlateformeColonnes => (x === 'tiktok' ? 'tiktok' : 'meta')
async function mesIndicateurs(supabase: Awaited<ReturnType<typeof utilisateur>>['supabase'], plateforme: PlateformeColonnes): Promise<Indicateur[]> {
  const t = TABLES_COLONNES[plateforme]
  const { data } = await supabase.from(t.indicateurs).select('id,nom,formule,format,description')
  return ((data ?? []) as { id: string; nom: string; formule: unknown; format: FormatIndicateur; description: string }[]).flatMap((x) => {
    const formule = lireFormule(x.formule, t.catalogue)
    return formule ? [{ ...x, formule }] : []
  })
}

// Le préréglage affiché : un de Rubis (« performance »…) ou un des miens (« p:<id> »). Il reste en place à la prochaine visite.
export async function choisirPrereglage(prereglage: string, plateforme?: PlateformeColonnes): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const t = TABLES_COLONNES[plateformeDe(plateforme)]
  const connu = t.catalogue.prereglages.some((p) => p.cle === prereglage)
  if (!connu) {
    if (!/^p:[0-9a-f-]{36}$/.test(prereglage)) return { probleme: 'Préréglage inconnu.' }
    const { data } = await m.supabase.from(t.prereglages).select('id').eq('id', prereglage.slice(2)).maybeSingle()
    if (!data) return { probleme: 'Préréglage inconnu.' }
  }
  const { error } = await m.supabase.from(t.reglages).upsert({ user_id: m.id, prereglage, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { ok: true }
}

// « Appliquer » : les colonnes cochées, dans l'ordre choisi, sans en faire un préréglage.
export async function appliquerColonnes(colonnes: string[], plateforme?: PlateformeColonnes): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const pf = plateformeDe(plateforme)
  const t = TABLES_COLONNES[pf]
  const cles = colonnesValables(colonnes, await mesIndicateurs(m.supabase, pf), t.catalogue)
  if (cles.length === 0) return { probleme: 'Coche au moins une colonne.' }
  const { error } = await m.supabase.from(t.reglages).upsert({ user_id: m.id, prereglage: 'libre', colonnes: cles, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { ok: true }
}

// « Enregistrer comme préréglage » : il s'ajoute à « Mes préréglages » et devient celui qui est affiché. Le même nom le remplace.
export async function enregistrerPrereglage(nom: string, colonnes: string[], plateforme?: PlateformeColonnes): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const pf = plateformeDe(plateforme)
  const t = TABLES_COLONNES[pf]
  const propre = String(nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!propre) return { probleme: 'Donne un nom au préréglage.' }
  if (t.catalogue.prereglages.some((p) => p.nom.toLowerCase() === propre.toLowerCase())) return { probleme: 'Ce nom est celui d’un préréglage de Rubis : choisis-en un autre.' }
  const cles = colonnesValables(colonnes, await mesIndicateurs(m.supabase, pf), t.catalogue)
  if (cles.length === 0) return { probleme: 'Coche au moins une colonne.' }
  const { data, error } = await m.supabase.from(t.prereglages).upsert({ user_id: m.id, nom: propre, colonnes: cles }, { onConflict: 'user_id,nom' }).select('id').single()
  if (error || !data) return { probleme: REFUS }
  const { error: e2 } = await m.supabase.from(t.reglages).upsert({ user_id: m.id, prereglage: `p:${(data as { id: string }).id}`, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (e2) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { ok: true }
}

// « Enregistrer l'indicateur » : une formule entre des indicateurs. Il devient une colonne au choix, sur les trois onglets.
export async function enregistrerIndicateur(v: { nom: string; formule: unknown; format: string; description: string }, plateforme?: PlateformeColonnes): Promise<{ indicateur: Indicateur } | { probleme: string }> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const t = TABLES_COLONNES[plateformeDe(plateforme)]
  const nom = String(v?.nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!nom) return { probleme: 'Donne un nom à l’indicateur.' }
  if (t.catalogue.colonnes.some((c) => c.nom.toLowerCase() === nom.toLowerCase())) return { probleme: 'Ce nom est déjà celui d’une colonne de Rubis : choisis-en un autre.' }
  const formule = lireFormule(v?.formule, t.catalogue)
  // Une formule qui ne se calcule pas (un signe en trop, une parenthèse ouverte) ne s'enregistre pas.
  if (!formule || !formuleComplete(formule)) return { probleme: 'La formule n’est pas complète : un indicateur, un signe, un indicateur.' }
  const format: FormatIndicateur = v?.format === 'pourcentage' || v?.format === 'dollars' ? v.format : 'nombre'
  const description = String(v?.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const { data, error } = await m.supabase.from(t.indicateurs).upsert({ user_id: m.id, nom, formule, format, description }, { onConflict: 'user_id,nom' }).select('id').single()
  if (error || !data) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { indicateur: { id: (data as { id: string }).id, nom, formule, format, description } }
}

// La largeur d'une colonne, glissée au bord de son titre (maquette validée le 26/12/2026) : elle reste en place à la prochaine
// visite, sur les trois onglets. L'écran l'a déjà prise : rien à redessiner.
export async function reglerLargeur(cle: string, largeur: number, plateforme?: PlateformeColonnes): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const l = largeurPropre(largeur)
  if (l === null || !clePropre(cle)) return { probleme: 'Largeur inconnue.' }
  const t = TABLES_COLONNES[plateformeDe(plateforme)]
  const { data, error: e1 } = await m.supabase.from(t.reglages).select('largeurs').maybeSingle()
  if (e1) return { probleme: REFUS }
  const largeurs = { ...lireLargeurs((data as { largeurs?: unknown } | null)?.largeurs), [cle]: l }
  const { error } = await m.supabase.from(t.reglages).upsert({ user_id: m.id, largeurs, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  return error ? { probleme: REFUS } : { ok: true }
}

// « Remettre les largeurs d'origine » (menu Colonnes) : chaque colonne reprend la largeur de départ de Rubis.
export async function remettreLargeurs(plateforme?: PlateformeColonnes): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const t = TABLES_COLONNES[plateformeDe(plateforme)]
  const { error } = await m.supabase.from(t.reglages).upsert({ user_id: m.id, largeurs: {}, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { ok: true }
}

// ---------- Allumer ou mettre en pause un ad set ou une pub (16/12/2026) ----------

// « fait » : ce que Meta a répondu à la relecture, et l'heure de cette relecture. « erreur » : rien n'a changé.
export type EtatPilote = { fait?: { vers: 'PAUSED' | 'ACTIVE'; etat: string; diffusion: string; heure: string }; erreur?: string }

// L'ordre part chez Meta, puis Rubis relit Meta : c'est la relecture qui est montrée, et rangée dans la liste.
// Chaque clic laisse une ligne dans le journal de Nigrou.
export async function piloterMeta(_: EtatPilote, formData: FormData): Promise<EtatPilote> {
  const niveau: NiveauPilote = formData.get('niveau') === 'adset' ? 'adset' : 'ad'
  const id = String(formData.get('id') ?? '')
  const vers = formData.get('vers') === 'ACTIVE' ? 'ACTIVE' : 'PAUSED'
  if (!/^\d{1,32}$/.test(id)) return { erreur: 'Objet inconnu.' }
  const m = await moi()
  if (!m) return { erreur: 'Reconnecte-toi à Rubis.' }
  // C'est bien un des miens : la base ne montre que mes lignes.
  const { data } = await m.supabase.from(TABLE_PILOTE[niveau]).select('id,nom,statut,etat').eq('id', id).maybeSingle()
  const ligne = data as { id: string; nom: string; statut: string; etat: string } | null
  if (!ligne) return { erreur: niveau === 'ad' ? 'Pub inconnue.' : 'Ad set inconnu.' }
  if (!metaPret() || !adminPret()) return { erreur: 'Meta n’est pas relié à Rubis.' }
  const jeton = await jetonMeta(m.id)
  if (!jeton) return { erreur: 'Meta a fermé la connexion. Reconnecte Meta dans Mes informations.' }
  const masculin = niveau === 'adset'
  const demande = `Interrupteur de Media buying : ${vers === 'PAUSED' ? 'mettre en pause' : 'allumer'} ${niveau === 'ad' ? 'la pub' : 'l’ad set'}`
  const avant = diffusionMeta(ligne.etat, { masculin }).label
  const noter = (resultat: 'fait' | 'erreur', apres: string, detail: string) =>
    m.supabase.from('nigrou_journal').insert({ origine: 'ordre', demande, cible: (ligne.nom || id).slice(0, 300), avant, apres, resultat, detail: detail.slice(0, 500) })
  try {
    const lu = await basculerChezMeta(jeton, id, vers)
    await rangerEtat(m.id, niveau, id, lu, jeton)
    revalidatePath('/media-buying')
    const diffusion = diffusionMeta(lu.etat, { masculin }).label
    if (lu.statut !== vers) {
      await noter('erreur', avant, `Meta dit encore « ${diffusion} ».`)
      return { erreur: `Meta n’a pas appliqué le changement : il dit encore « ${diffusion} ». Rien n’a changé.` }
    }
    await noter('fait', diffusion, 'Vérifié sur Meta.')
    const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }).format(new Date())
    return { fait: { vers, etat: lu.etat, diffusion, heure } }
  } catch (e) {
    const dit = !(e instanceof ErreurMeta)
      ? 'Meta n’a pas répondu.'
      : e.genre === 'jeton'
        ? 'Meta a fermé la connexion. Reconnecte Meta dans Mes informations.'
        : e.genre === 'limite'
          ? 'Meta demande d’attendre un peu. Réessaie dans quelques minutes.'
          : e.genre === 'droit'
            ? 'Meta refuse : il manque la permission de modifier les pubs. Reconnecte Meta et accepte tout ce qui est demandé.'
            : `Meta a refusé : ${e.message.replace(/[.\s]+$/, '')}.`
    await noter('erreur', avant, dit)
    return { erreur: `${dit} Rien n’a changé.` }
  }
}

// Le même interrupteur pour TikTok (lot D, maquette validée le 24/12/2026) : l'ordre part chez TikTok, puis Rubis relit
// TikTok ; c'est la relecture qui est montrée et rangée dans la liste. Chaque clic laisse une ligne dans le journal de Nigrou.
export type EtatPiloteTiktok = { fait?: { vers: 'DISABLE' | 'ENABLE'; diffuse: boolean; diffusion: string; heure: string }; erreur?: string }
export async function piloterTiktok(_: EtatPiloteTiktok, formData: FormData): Promise<EtatPiloteTiktok> {
  const niveau: NiveauTiktok = formData.get('niveau') === 'adgroup' ? 'adgroup' : 'ad'
  const id = String(formData.get('id') ?? '')
  const vers = formData.get('vers') === 'ENABLE' ? 'ENABLE' : 'DISABLE'
  if (!/^\d{1,32}$/.test(id)) return { erreur: 'Objet inconnu.' }
  const m = await moi()
  if (!m) return { erreur: 'Reconnecte-toi à Rubis.' }
  // C'est bien un des miens : la base ne montre que mes lignes.
  const { data } = await m.supabase.from(TABLE_TIKTOK[niveau]).select('id,nom,etat,statut,compte_id,campagne_id').eq('id', id).maybeSingle()
  const ligne = data as { id: string; nom: string; etat: string; statut: string; compte_id: string; campagne_id: string } | null
  if (!ligne) return { erreur: niveau === 'ad' ? 'Pub inconnue.' : 'Ad set inconnu.' }
  if (supprimeChezTiktok(ligne)) return { erreur: niveau === 'ad' ? 'Cette pub est supprimée chez TikTok : elle ne se rallume pas d’ici.' : 'Cet ad set est supprimé chez TikTok : il ne se rallume pas d’ici.' }
  if (!adminPret()) return { erreur: 'TikTok n’est pas relié à Rubis.' }
  const jeton = await jetonTiktok(m.id)
  if (!jeton) return { erreur: 'TikTok a fermé la connexion. Reconnecte TikTok dans Mes informations.' }
  const masculin = niveau === 'adgroup'
  const demande = `Interrupteur de Media buying, TikTok : ${vers === 'DISABLE' ? 'mettre en pause' : 'allumer'} ${niveau === 'ad' ? 'la pub' : 'l’ad set'}`
  const avant = diffusionTiktok(ligne, masculin).label
  const noter = (resultat: 'fait' | 'erreur', apres: string, detail: string) =>
    m.supabase.from('nigrou_journal').insert({ origine: 'ordre', demande, cible: (ligne.nom || id).slice(0, 300), avant, apres, resultat, detail: detail.slice(0, 500) })
  try {
    const lu = await basculerChezTiktok(jeton, ligne.compte_id, niveau, id, ligne.campagne_id, vers)
    await rangerEtatTiktok(m.id, lu)
    revalidatePath('/media-buying')
    const d = diffusionTiktok(lu.objet, masculin)
    if (lu.objet.etat !== vers) {
      await noter('erreur', avant, `TikTok dit encore « ${d.label} ».`)
      return { erreur: `TikTok n’a pas appliqué le changement : il dit encore « ${d.label} ». Rien n’a changé.` }
    }
    await noter('fait', d.label, 'Vérifié sur TikTok.')
    const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }).format(new Date())
    return { fait: { vers, diffuse: d.ton === 'ok', diffusion: d.label, heure } }
  } catch (e) {
    const dit = !(e instanceof ErreurTiktok)
      ? 'TikTok n’a pas répondu.'
      : e.genre === 'jeton'
        ? 'TikTok a fermé la connexion. Reconnecte TikTok dans Mes informations.'
        : e.genre === 'limite'
          ? 'TikTok demande d’attendre un peu. Réessaie dans quelques minutes.'
          : e.genre === 'droit'
            ? 'TikTok refuse : il manque la permission de modifier les pubs. Reconnecte TikTok et accepte tout ce qui est demandé.'
            : `TikTok a refusé : ${e.message.replace(/[.\s]+$/, '')}.`
    await noter('erreur', avant, dit)
    return { erreur: `${dit} Rien n’a changé.` }
  }
}
