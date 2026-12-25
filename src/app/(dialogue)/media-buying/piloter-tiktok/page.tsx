import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormPiloterTiktok } from '@/components/FormPiloterTiktok'
import { jetonTiktok } from '@/lib/donnees-tiktok'
import { TABLE_TIKTOK, etatChezTiktok, supprimeChezTiktok, type EtatTiktok, type NiveauTiktok } from '@/lib/piloter-tiktok'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { ErreurTiktok } from '@/lib/tiktok-api'
import { diffusionTiktok } from '@/lib/tiktok-envoi'

export const metadata: Metadata = { title: 'Allumer ou mettre en pause' }

// Allumer ou mettre en pause un ad set ou une pub chez TikTok (lot D, maquette validée le 24/12/2026), comme Meta. La
// fenêtre lit TikTok en ouvrant : ce qu'elle montre est l'état de l'instant, pas celui de la dernière lecture de l'heure.
export default async function PiloterTiktok({ searchParams }: { searchParams: Promise<{ niveau?: string | string[]; id?: string | string[]; retour?: string | string[]; client?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const niveau: NiveauTiktok = un(sp.niveau) === 'adgroup' ? 'adgroup' : 'ad'
  const id = un(sp.id)
  if (!/^\d{1,32}$/.test(id)) notFound()
  // Le retour : la même vue de Media buying, avec ses filtres. Rien d'autre qu'une suite de filtres ne passe.
  // Ouverte depuis la fiche d'un client (onglet Ads) : on y revient.
  const depuis = /^[0-9a-f-]{36}$/.test(un(sp.client)) ? `/clients/${un(sp.client)}` : '/media-buying'
  const retour = /^[A-Za-z0-9=&,._%-]{0,1500}$/.test(un(sp.retour)) && un(sp.retour) ? `${depuis}?${un(sp.retour)}` : depuis
  const { supabase, id: moi } = await utilisateur()
  if (!moi) notFound()
  const { data } = await supabase.from(TABLE_TIKTOK[niveau]).select(niveau === 'ad' ? 'id,nom,etat,statut,compte_id,campagne_id,adgroup_id' : 'id,nom,etat,statut,compte_id,campagne_id').eq('id', id).maybeSingle()
  const ligne = data as { id: string; nom: string; etat: string; statut: string; compte_id: string; campagne_id: string; adgroup_id?: string } | null
  if (!ligne) notFound()
  const [{ data: campagne }, { data: adgroup }] = await Promise.all([
    supabase.from('tiktok_campagnes').select('nom').eq('id', ligne.campagne_id).maybeSingle(),
    ligne.adgroup_id ? supabase.from('tiktok_adgroups').select('nom').eq('id', ligne.adgroup_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const chemin = [(campagne as { nom: string } | null)?.nom, (adgroup as { nom: string } | null)?.nom].filter(Boolean).join(' › ')

  // Ce que TikTok dit à l'instant.
  let vivant: EtatTiktok | null = null
  let probleme = ''
  if (!adminPret()) probleme = 'TikTok n’est pas relié à Rubis.'
  else {
    const jeton = await jetonTiktok(moi)
    if (!jeton) probleme = 'TikTok a fermé la connexion. Reconnecte TikTok dans Mes informations.'
    else
      try {
        vivant = await etatChezTiktok(jeton, ligne.compte_id, niveau, id, ligne.campagne_id)
        if (!vivant) probleme = niveau === 'ad' ? 'TikTok ne trouve plus cette pub.' : 'TikTok ne trouve plus cet ad set.'
      } catch (e) {
        probleme = e instanceof ErreurTiktok && e.genre === 'limite' ? 'TikTok demande d’attendre un peu. Réessaie dans quelques minutes.' : e instanceof ErreurTiktok && e.genre === 'jeton' ? 'TikTok a fermé la connexion. Reconnecte TikTok dans Mes informations.' : 'TikTok ne répond pas pour l’instant. Réessaie.'
      }
  }
  const masculin = niveau === 'adgroup'
  const fini = vivant ? supprimeChezTiktok(vivant.objet) : false
  if (fini) probleme = niveau === 'ad' ? 'Cette pub est supprimée chez TikTok : elle ne se rallume pas d’ici.' : 'Cet ad set est supprimé chez TikTok : il ne se rallume pas d’ici.'
  const vers = !vivant || fini ? '' : vivant.objet.etat === 'ENABLE' ? 'DISABLE' : 'ENABLE'
  const parentEteint = vivant?.campagne.etat === 'DISABLE' ? 'sa campagne est en pause' : vivant?.adgroup?.etat === 'DISABLE' ? 'son ad set est en pause' : ''
  const luA = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }).format(new Date())
  return (
    <FormPiloterTiktok
      niveau={niveau}
      id={id}
      nom={vivant?.objet.nom || ligne.nom || 'Sans nom'}
      chemin={chemin}
      vers={vers}
      diffusion={vivant ? diffusionTiktok(vivant.objet, masculin).label : ''}
      luA={luA}
      probleme={probleme}
      parentEteint={parentEteint}
      retour={retour}
    />
  )
}
