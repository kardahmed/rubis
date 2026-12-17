import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormPiloterMeta } from '@/components/FormPiloterMeta'
import { jetonMeta } from '@/lib/donnees-meta'
import { ErreurMeta } from '@/lib/meta-api'
import { metaPret } from '@/lib/meta-cle'
import { diffusionMeta } from '@/lib/meta-libelles'
import { TABLE_PILOTE, etatChezMeta, type EtatMeta, type NiveauPilote } from '@/lib/piloter-meta'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Allumer ou mettre en pause' }

// Allumer ou mettre en pause un ad set ou une pub chez Meta (16/12/2026). La fenêtre lit Meta en ouvrant :
// ce qu'elle montre est l'état de l'instant, pas celui de la dernière lecture de l'heure.
export default async function Piloter({ searchParams }: { searchParams: Promise<{ niveau?: string | string[]; id?: string | string[]; retour?: string | string[]; client?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const niveau: NiveauPilote = un(sp.niveau) === 'adset' ? 'adset' : 'ad'
  const id = un(sp.id)
  if (!/^\d{1,32}$/.test(id)) notFound()
  // Le retour : la même vue de Media buying, avec ses filtres. Rien d'autre qu'une suite de filtres ne passe.
  // Ouverte depuis la fiche d'un client (onglet Ads) : on y revient.
  const depuis = /^[0-9a-f-]{36}$/.test(un(sp.client)) ? `/clients/${un(sp.client)}` : '/media-buying'
  const retour = /^[A-Za-z0-9=&,._%-]{0,1500}$/.test(un(sp.retour)) && un(sp.retour) ? `${depuis}?${un(sp.retour)}` : depuis
  const { supabase, id: moi } = await utilisateur()
  if (!moi) notFound()
  const { data } = await supabase.from(TABLE_PILOTE[niveau]).select(niveau === 'ad' ? 'id,nom,statut,etat,campagne_id,adset_id' : 'id,nom,statut,etat,campagne_id').eq('id', id).maybeSingle()
  const ligne = data as { id: string; nom: string; statut: string; etat: string; campagne_id: string; adset_id?: string } | null
  if (!ligne) notFound()
  const [{ data: campagne }, { data: adset }] = await Promise.all([
    supabase.from('meta_campagnes').select('nom,statut').eq('id', ligne.campagne_id).maybeSingle(),
    ligne.adset_id ? supabase.from('meta_adsets').select('nom,statut').eq('id', ligne.adset_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const c = campagne as { nom: string; statut: string } | null
  const s = adset as { nom: string; statut: string } | null
  const chemin = [c?.nom, s?.nom].filter(Boolean).join(' › ')

  // Ce que Meta dit à l'instant.
  let vivant: EtatMeta | null = null
  let probleme = ''
  if (!metaPret() || !adminPret()) probleme = 'Meta n’est pas relié à Rubis.'
  else {
    const jeton = await jetonMeta(moi)
    if (!jeton) probleme = 'Meta a fermé la connexion. Reconnecte Meta dans Mes informations.'
    else
      try {
        vivant = await etatChezMeta(jeton, id)
      } catch (e) {
        probleme = e instanceof ErreurMeta && e.genre === 'limite' ? 'Meta demande d’attendre un peu. Réessaie dans quelques minutes.' : e instanceof ErreurMeta && e.genre === 'jeton' ? 'Meta a fermé la connexion. Reconnecte Meta dans Mes informations.' : 'Meta ne répond pas pour l’instant. Réessaie.'
      }
  }
  const masculin = niveau === 'adset'
  const fini = vivant ? ['ARCHIVED', 'DELETED'].includes(vivant.statut) || ['ARCHIVED', 'DELETED'].includes(vivant.etat) : false
  if (fini) probleme = `${niveau === 'ad' ? 'Cette pub est' : 'Cet ad set est'} ${vivant!.etat === 'DELETED' || vivant!.statut === 'DELETED' ? (masculin ? 'supprimé' : 'supprimée') : masculin ? 'archivé' : 'archivée'} chez Meta : ${masculin ? 'il' : 'elle'} ne se rallume pas d’ici.`
  const vers = !vivant || fini ? '' : vivant.statut === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
  const parentEteint = c?.statut === 'PAUSED' ? 'sa campagne est en pause' : s?.statut === 'PAUSED' ? 'son ad set est en pause' : ''
  const luA = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }).format(new Date())
  return (
    <FormPiloterMeta
      niveau={niveau}
      id={id}
      nom={vivant?.nom || ligne.nom || 'Sans nom'}
      chemin={chemin}
      vers={vers}
      diffusion={vivant ? diffusionMeta(vivant.etat, { masculin }).label : ''}
      luA={luA}
      probleme={probleme}
      parentEteint={parentEteint}
      retour={retour}
    />
  )
}
