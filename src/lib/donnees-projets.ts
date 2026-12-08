// Lectures des projets : la liste, et ce qui est rentré et sorti pour chacun.
import { estIdentifiant, lireProfil } from './donnees'
import { createClient } from './supabase/server'
import type { Projet, RentreeProjet, SortieProjet, Taux } from './projets'
import { TITRES, type DeviseCompte, type GenreMouvement } from './tresorerie'

// L'agence d'abord (créée la première fois qu'on en a besoin), puis les autres dans l'ordre où il les a créés.
export async function listerProjets(): Promise<Projet[]> {
  const supabase = await createClient()
  await supabase.rpc('projets_agence')
  const { data, error } = await supabase.from('projets').select('id,nom,agence,created_at').order('agence', { ascending: false }).order('created_at')
  if (error) throw new Error(`Lecture des projets : ${error.message}`)
  return (data ?? []) as Projet[]
}

export async function lireProjet(id: string): Promise<Projet | null> {
  if (!estIdentifiant(id)) return null
  return (await listerProjets()).find((p) => p.id === id) ?? null
}

// Le projet d'une facture ou d'une sortie : le sien, sinon l'agence.
export const projetOuAgence = (projetId: string | null, projets: Projet[]) => projetId ?? projets.find((p) => p.agence)?.id ?? ''

export async function lireProjets(): Promise<{ projets: Projet[]; rentrees: RentreeProjet[]; sorties: SortieProjet[]; taux: Taux }> {
  const supabase = await createClient()
  const [projets, profil] = await Promise.all([listerProjets(), lireProfil()])
  const [factures, paiements, mouvements, comptes, facturesLlc, paiementsLlc, depensesLlc, comptesLlc] = await Promise.all([
    supabase.from('factures_vue').select('id,numero,client_nom,projet_id').eq('statut', 'validee'),
    supabase.from('paiements').select('id,facture_id,date,montant,cheque_statut'),
    supabase.from('mouvements').select('id,date,genre,de,montant,libelle,projet_id,created_at').in('genre', ['depense', 'pub', 'frais']).order('date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('comptes').select('id,nom,devise'),
    // La LLC (partie 3) : les paiements de ses factures validées, leurs frais Stripe, et ses dépenses.
    supabase.from('llc_factures').select('id,numero,projet_id,devise,llc_clients(nom)').eq('statut', 'validee'),
    supabase.from('llc_paiements').select('id,facture_id,compte_id,mode,date,montant,frais'),
    supabase.from('llc_mouvements').select('id,date,de,montant,libelle,projet_id').eq('genre', 'depense'),
    supabase.from('llc_comptes').select('id,nom,devise'),
  ])
  if (factures.error) throw new Error(`Lecture des factures : ${factures.error.message}`)
  if (paiements.error) throw new Error(`Lecture des paiements : ${paiements.error.message}`)
  if (mouvements.error) throw new Error(`Lecture des sorties : ${mouvements.error.message}`)
  if (comptes.error) throw new Error(`Lecture des comptes : ${comptes.error.message}`)
  if (facturesLlc.error) throw new Error(`Lecture des factures de la LLC : ${facturesLlc.error.message}`)
  if (paiementsLlc.error) throw new Error(`Lecture des paiements de la LLC : ${paiementsLlc.error.message}`)
  if (depensesLlc.error) throw new Error(`Lecture des dépenses de la LLC : ${depensesLlc.error.message}`)
  if (comptesLlc.error) throw new Error(`Lecture des comptes de la LLC : ${comptesLlc.error.message}`)

  const parFacture = new Map((factures.data as { id: string; numero: string | null; client_nom: string; projet_id: string | null }[]).map((f) => [f.id, f]))
  const parCompte = new Map((comptes.data as { id: string; nom: string; devise: DeviseCompte }[]).map((c) => [c.id, c]))
  const rentrees: RentreeProjet[] = (paiements.data as { id: string; facture_id: string; date: string; montant: number; cheque_statut: string | null }[])
    .filter((p) => p.cheque_statut !== 'rejete' && parFacture.has(p.facture_id))
    .map((p) => {
      const f = parFacture.get(p.facture_id)!
      return { id: p.id, projet_id: projetOuAgence(f.projet_id, projets), date: p.date, facture_id: f.id, facture_numero: f.numero ?? '', client_nom: f.client_nom, montant: Number(p.montant), devise: 'DZD' as const, llc: false, lien: `/factures/${f.id}` }
    })
  const sorties: SortieProjet[] = (mouvements.data as { id: string; date: string; genre: GenreMouvement; de: string; montant: number; libelle: string; projet_id: string | null }[]).map((m) => {
    const compte = parCompte.get(m.de)
    return {
      id: m.id,
      projet_id: projetOuAgence(m.projet_id, projets),
      date: m.date,
      titre: TITRES[m.genre],
      detail: m.libelle,
      compte_nom: compte?.nom ?? 'Compte',
      montant: Number(m.montant),
      devise: compte?.devise ?? 'DZD',
    }
  })

  // La LLC : un paiement va au projet de sa facture (l'agence d'office), ses frais Stripe aussi.
  type FactureLlcBrute = { id: string; numero: string | null; projet_id: string | null; devise: 'USD' | 'EUR'; llc_clients: { nom: string } | null }
  const parFactureLlc = new Map((facturesLlc.data as unknown as FactureLlcBrute[]).map((f) => [f.id, f]))
  const parCompteLlc = new Map((comptesLlc.data as { id: string; nom: string; devise: 'USD' | 'EUR' }[]).map((c) => [c.id, c]))
  for (const p of paiementsLlc.data as { id: string; facture_id: string; compte_id: string; mode: 'stripe' | 'virement' | 'especes'; date: string; montant: number | string; frais: number | string }[]) {
    const f = parFactureLlc.get(p.facture_id)
    if (!f) continue
    const projet = projetOuAgence(f.projet_id, projets)
    rentrees.push({ id: `llc-${p.id}`, projet_id: projet, date: p.date, facture_id: f.id, facture_numero: f.numero ?? '', client_nom: f.llc_clients?.nom ?? '', montant: Number(p.montant), devise: f.devise, llc: true, lien: `/llc/factures/${f.id}` })
    if (Number(p.frais) > 0)
      sorties.push({
        id: `llc-frais-${p.id}`,
        projet_id: projet,
        date: p.date,
        titre: p.mode === 'stripe' ? 'Frais Stripe' : 'Frais',
        detail: f.numero ?? '',
        compte_nom: `${parCompteLlc.get(p.compte_id)?.nom ?? 'Compte'} (LLC)`,
        montant: Number(p.frais),
        devise: f.devise,
      })
  }
  for (const m of depensesLlc.data as { id: string; date: string; de: string; montant: number | string; libelle: string; projet_id: string | null }[]) {
    const compte = parCompteLlc.get(m.de)
    sorties.push({ id: `llc-${m.id}`, projet_id: projetOuAgence(m.projet_id, projets), date: m.date, titre: 'Dépense de la LLC', detail: m.libelle, compte_nom: `${compte?.nom ?? 'Compte'} (LLC)`, montant: Number(m.montant), devise: compte?.devise ?? 'USD' })
  }

  rentrees.sort((a, b) => b.date.localeCompare(a.date))
  sorties.sort((a, b) => b.date.localeCompare(a.date))
  return { projets, rentrees, sorties, taux: { usd: profil.taux_dollar ? Number(profil.taux_dollar) : null, eur: profil.taux_euro ? Number(profil.taux_euro) : null } }
}
