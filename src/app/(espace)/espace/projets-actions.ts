'use server'

// Le client marque sa tâche de projet faite (proposition 4) : la base vérifie que la tâche est bien la sienne. Je suis prévenu par
// e-mail quand l'envoi d'e-mails est prêt ; la tâche montre son message et ses fichiers, et je peux la rouvrir.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { emailPret, envoyerEmail } from '@/lib/email'
import { estIdentifiant } from '@/lib/donnees'
import { estLien, saisies, texte } from '@/lib/format'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const echapper = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c] as string)

export async function marquerFait(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Votre session a expiré. Reconnectez-vous, puis réessayez.', valeurs }
  const tache = String(formData.get('tache') ?? '')
  const projet = String(formData.get('projet') ?? '')
  if (!estIdentifiant(tache) || !estIdentifiant(projet)) return { erreur: 'Cette tâche est introuvable.', valeurs }
  const reponse = texte(formData.get('reponse'), 2000)
  const lien = texte(formData.get('fichiers'), 490)
  if (lien && !estLien(lien)) return { erreur: 'Le lien de vos fichiers doit commencer par https://.', valeurs }
  const fichiers = lien ? [{ nom: 'Fichiers', url: lien }] : []
  const { data, error } = await supabase.rpc('espace_tache_faite', { p_tache: tache, p_reponse: reponse, p_fichiers: fichiers })
  if (error) return { erreur: /introuvable/.test(error.message) ? 'Cette tâche est introuvable.' : 'Votre réponse n’a pas pu être envoyée. Réessayez.', valeurs }
  const r = (data ?? {}) as { proprio?: string; client?: string; titre?: string; mission?: string; projet?: string; deja?: boolean }
  // Prévenir l'agence : une ligne, le message, le lien des fichiers, et le projet dans Rubis.
  if (!r.deja && r.proprio && emailPret() && adminPret()) {
    try {
      const email = (await adminClient().auth.admin.getUserById(r.proprio)).data.user?.email
      if (email) {
        const { data: m } = await adminClient().from('missions').select('client_id').eq('id', r.mission ?? '').maybeSingle()
        const adresse = m ? `https://rubis.ahmatkard.com/clients/${(m as { client_id: string }).client_id}/projets/${r.mission}` : 'https://rubis.ahmatkard.com'
        const lignes = [`${r.client} a marqué « ${r.titre} » comme fait (${r.projet}).`, reponse ? `Son message : ${reponse}` : '', lien ? `Ses fichiers : ${lien}` : ''].filter(Boolean)
        await envoyerEmail({
          a: email,
          nom: 'Rubis',
          sujet: `${r.client} : « ${r.titre} » est fait`,
          texte: `${lignes.join('\n')}\n\n${adresse}`,
          html: `${lignes.map((l) => `<p>${echapper(l)}</p>`).join('')}<p><a href="${adresse}">Ouvrir le projet</a></p>`,
        })
      }
    } catch {
      // L'e-mail ne part pas : la tâche est faite quand même, et sa réponse se voit dans le projet.
    }
  }
  revalidatePath('/espace', 'layout')
  redirect(`/espace/projets/${projet}`)
}
