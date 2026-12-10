'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { aujourdhui, estDate } from '@/lib/calculs'
import { estCategorie } from '@/lib/categories'
import { estIdentifiant, listerFrais } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'
import { choixBC, listerComptes } from '@/lib/donnees-tresorerie'
import { lireCentimes, lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import { prochainApresPaiement, type Compte, type DeviseCompte } from '@/lib/tresorerie'
import type { Etat } from '@/lib/types'

const DEVISES: DeviseCompte[] = ['DZD', 'USD', 'EUR']
// Un montant en DA se lit sans centimes, un montant en devises avec.
const lireSelon = (v: FormDataEntryValue | null, devise: DeviseCompte) => (devise === 'DZD' ? lireMontant(v) : lireCentimes(v))

function finir(chemin = '/tresorerie'): never {
  revalidatePath('/tresorerie', 'layout')
  redirect(chemin)
}

// Ajouter un compte : son nom, sa banque, sa devise, ses deux chiffres au départ, et s'il est le compte principal.
export async function ajouterCompte(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const nom = texte(formData.get('nom'), 80)
  if (!nom) return { erreur: 'Donne un nom au compte.', valeurs }
  const devise = DEVISES.find((d) => d === formData.get('devise'))
  if (!devise) return { erreur: 'Choisis la devise du compte.', valeurs }
  const principal = formData.get('principal') === 'on'
  if (principal && devise !== 'DZD') return { erreur: 'Le compte principal reçoit les virements et les chèques de tes factures, en DA : choisis un compte en DA.', valeurs }

  if (principal) await supabase.from('comptes').update({ principal: false }).eq('principal', true)
  const { error } = await supabase.from('comptes').insert({
    nom,
    banque: texte(formData.get('banque'), 80),
    numero: texte(formData.get('numero'), 20).replace(/\D/g, ''),
    devise,
    principal,
    depart: lireSelon(formData.get('travail'), devise),
    solde_depart: lireSelon(formData.get('solde'), devise),
    depart_le: aujourdhui(),
  })
  if (error) return { erreur: 'Le compte n’a pas pu être ajouté. Réessaie.', valeurs }
  finir()
}

const trouver = (comptes: Compte[], v: FormDataEntryValue | null) => comptes.find((c) => c.id === String(v ?? ''))

// Modifier un compte : son nom, sa banque, s'il est le principal, et ses deux chiffres au départ.
// La devise ne change pas ; « Espèces en main » garde son nom.
export async function modifierCompte(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const compte = trouver(await listerComptes(), formData.get('id'))
  if (!compte) return { erreur: 'Ce compte est introuvable.', valeurs }
  const banque = compte.genre === 'banque'
  const nom = banque ? texte(formData.get('nom'), 80) : compte.nom
  if (!nom) return { erreur: 'Donne un nom au compte.', valeurs }
  const principal = banque && compte.devise === 'DZD' && formData.get('principal') === 'on'

  if (principal && !compte.principal) await supabase.from('comptes').update({ principal: false }).eq('principal', true)
  const { error } = await supabase
    .from('comptes')
    .update({
      nom,
      banque: banque ? texte(formData.get('banque'), 80) : '',
      numero: banque ? texte(formData.get('numero'), 20).replace(/\D/g, '') : '',
      principal,
      depart: lireSelon(formData.get('travail'), compte.devise),
      solde_depart: lireSelon(formData.get('solde'), compte.devise),
    })
    .eq('id', compte.id)
  if (error) return { erreur: 'Le compte n’a pas pu être modifié. Réessaie.', valeurs }
  finir(`/tresorerie/${compte.id}`)
}

// Nouveau mouvement : un versement (liquide vers un compte), un retrait (l'inverse) ou un virement entre ses comptes.
export async function enregistrerMouvement(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const genre = (['versement', 'retrait', 'virement'] as const).find((g) => g === formData.get('genre'))
  if (!genre) return { erreur: 'Choisis le mouvement.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du mouvement.', valeurs }
  const comptes = await listerComptes()
  const de = trouver(comptes, formData.get('de'))
  const vers = trouver(comptes, formData.get('vers'))
  if (!de || !vers) return { erreur: 'Choisis les deux comptes.', valeurs }
  if (de.id === vers.id) return { erreur: 'Choisis deux comptes différents.', valeurs }
  if (de.devise !== vers.devise) return { erreur: 'Les deux comptes n’ont pas la même devise : passe par « Acheter des devises ».', valeurs }
  if (genre === 'versement' && (de.genre !== 'especes' || vers.genre !== 'banque')) return { erreur: 'Un versement part de « Espèces en main » vers un compte en banque.', valeurs }
  if (genre === 'retrait' && (de.genre !== 'banque' || vers.genre !== 'especes')) return { erreur: 'Un retrait part d’un compte en banque vers « Espèces en main ».', valeurs }
  if (genre === 'virement' && (de.genre !== 'banque' || vers.genre !== 'banque')) return { erreur: 'Entre tes comptes : choisis deux comptes en banque.', valeurs }
  const montant = lireSelon(formData.get('montant'), de.devise)
  if (montant <= 0) return { erreur: 'Saisis le montant.', valeurs }

  const { error } = await supabase.from('mouvements').insert({ date, genre, de: de.id, vers: vers.id, montant, libelle: texte(formData.get('note'), 160) })
  if (error) return { erreur: 'Le mouvement n’a pas pu être enregistré. Réessaie.', valeurs }
  finir()
}

// Acheter des devises : les DA donnés (et le compte d'où ils sortent), les dollars ou euros reçus (et le compte où ils vont).
export async function enregistrerAchat(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date de l’achat.', valeurs }
  const comptes = await listerComptes()
  const pris = trouver(comptes, formData.get('pris'))
  const verse = trouver(comptes, formData.get('verse'))
  if (!pris || pris.devise !== 'DZD') return { erreur: 'Choisis le compte en DA d’où sortent les dinars.', valeurs }
  if (!verse || verse.devise === 'DZD') return { erreur: 'Choisis le compte en dollars ou en euros où tu verses les devises.', valeurs }
  const montant = lireMontant(formData.get('donne'))
  if (montant <= 0) return { erreur: 'Saisis les DA que tu donnes.', valeurs }
  const recu = lireCentimes(formData.get('recu'))
  if (recu <= 0) return { erreur: 'Saisis les devises que tu reçois.', valeurs }
  const bc = String(formData.get('bc') ?? '')
  if (bc && !(await choixBC()).some(([id]) => id === bc)) return { erreur: 'Ce bon de commande est introuvable.', valeurs }

  const { error } = await supabase.from('mouvements').insert({ date, genre: 'achat', de: pris.id, vers: verse.id, montant, recu, budget_id: bc || null })
  if (error) return { erreur: 'L’achat n’a pas pu être enregistré. Réessaie.', valeurs }
  finir()
}

// Nouvelle sortie : une dépense, la pub payée, ou ce qu'il prend pour lui (l'argent reste sur le compte et devient le sien).
export async function enregistrerSortie(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const genre = (['depense', 'pub', 'pour_moi'] as const).find((g) => g === formData.get('genre'))
  if (!genre) return { erreur: 'Choisis la sortie.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date.', valeurs }
  const compte = trouver(await listerComptes(), formData.get('compte'))
  if (!compte) return { erreur: 'Choisis le compte.', valeurs }
  const montant = lireSelon(formData.get('montant'), compte.devise)
  if (montant <= 0) return { erreur: 'Saisis le montant.', valeurs }
  const libelle = texte(formData.get('libelle'), 160)
  if (genre === 'depense' && !libelle) return { erreur: 'Dis ce que c’est.', valeurs }
  const bc = genre === 'pub' ? String(formData.get('bc') ?? '') : ''
  if (bc && !(await choixBC()).some(([id]) => id === bc)) return { erreur: 'Ce bon de commande est introuvable.', valeurs }
  // Une dépense ou une pub va à un projet (l'agence d'office) ; « Pour toi » à aucun.
  const projet = genre === 'pour_moi' ? undefined : (await listerProjets()).find((p) => p.id === String(formData.get('projet_id') ?? ''))
  // Une dépense peut viser une facture validée (frais d'une facture, 06/12/2026).
  const facture = genre === 'depense' ? String(formData.get('facture_id') ?? '') : ''
  if (facture && !(await factureValidee(supabase, facture))) return { erreur: 'Cette facture est introuvable.', valeurs }

  const lue = String(formData.get('categorie') ?? '')
  const categorie = genre === 'pub' ? 'pub' : estCategorie(lue) ? lue : null
  const { error } = await supabase
    .from('mouvements')
    .insert({ date, genre, de: compte.id, montant, libelle: genre === 'pour_moi' ? '' : libelle, budget_id: bc || null, projet_id: projet?.id ?? null, facture_id: facture || null, categorie })
  if (error) return { erreur: 'La sortie n’a pas pu être enregistrée. Réessaie.', valeurs }
  finir()
}

// Solde de la banque : il recopie ce qu'il voit sur sa banque.
export async function mettreAJourSolde(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const compte = trouver(await listerComptes(), formData.get('compte'))
  if (!compte) return { erreur: 'Ce compte est introuvable.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date.', valeurs }
  if (date < compte.depart_le) return { erreur: 'Choisis une date à partir du jour où tu as ajouté le compte.', valeurs }
  if (!String(formData.get('solde') ?? '').trim()) return { erreur: 'Saisis le solde que tu vois sur ta banque.', valeurs }
  const montant = lireSelon(formData.get('solde'), compte.devise)

  const { error } = await supabase.from('soldes_banque').insert({ compte_id: compte.id, date, montant })
  if (error) return { erreur: 'Le solde n’a pas pu être enregistré. Réessaie.', valeurs }
  finir(`/tresorerie/${compte.id}`)
}

// « Mes frais », bouton « Payé » : la dépense sort du compte choisi, et la date du prochain paiement avance.
export async function abonnementPaye(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('frais_id') ?? '')
  const frais = estIdentifiant(id) ? (await listerFrais()).find((f) => f.id === id) : undefined
  if (!frais) return { erreur: 'Cet abonnement est introuvable.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du paiement.', valeurs }
  const compte = trouver(await listerComptes(), formData.get('compte'))
  if (!compte) return { erreur: 'Choisis le compte d’où il est payé.', valeurs }
  const montant = lireSelon(formData.get('montant'), compte.devise)
  if (montant <= 0) return { erreur: 'Saisis le montant payé.', valeurs }

  const projet = (await listerProjets()).find((p) => p.id === String(formData.get('projet_id') ?? ''))
  const { error } = await supabase
    .from('mouvements')
    .insert({ date, genre: 'frais', de: compte.id, montant, frais_id: frais.id, libelle: texte(frais.nom, 160), projet_id: projet?.id ?? null })
  if (error) return { erreur: 'Le paiement n’a pas pu être enregistré. Réessaie.', valeurs }
  const prochain = prochainApresPaiement(frais.prochain_paiement, frais.rythme, date)
  if (prochain) await supabase.from('frais').update({ prochain_paiement: prochain }).eq('id', frais.id)
  revalidatePath('/frais')
  finir('/frais')
}

// ---------- Frais d'une facture (maquette validée le 06/12/2026) ----------
// Une dépense de la trésorerie qui vise une facture validée. Jamais montrée au client.

type Base = Awaited<ReturnType<typeof utilisateur>>['supabase']

// La seule facture qu'une dépense peut viser : une facture validée de la personne (le reste, la base le refuse aussi).
async function factureValidee(supabase: Base, id: string): Promise<boolean> {
  if (!estIdentifiant(id)) return false
  const { data, error } = await supabase.from('factures').select('id').eq('id', id).eq('statut', 'validee').maybeSingle()
  return !error && Boolean(data)
}

function finirDevis(id: string): never {
  revalidatePath('/tresorerie', 'layout')
  revalidatePath(`/devis/${id}`)
  redirect(`/devis/${id}`)
}

function finirFacture(id: string): never {
  revalidatePath('/tresorerie', 'layout')
  revalidatePath(`/factures/${id}`)
  redirect(`/factures/${id}`)
}

// « Ajouter un frais » depuis la facture : une dépense du compte choisi, qui vise cette facture.
export async function ajouterFraisFacture(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const facture = String(formData.get('facture_id') ?? '')
  // Un frais lié au devis, même avant la facture (lot 5, 09/12/2026).
  const devis = String(formData.get('devis_id') ?? '')
  if (devis) {
    if (!estIdentifiant(devis)) return { erreur: 'Ce devis est introuvable.', valeurs }
    const { data } = await supabase.from('devis').select('id').eq('id', devis).maybeSingle()
    if (!data) return { erreur: 'Ce devis est introuvable.', valeurs }
  } else if (!(await factureValidee(supabase, facture))) return { erreur: 'Cette facture est introuvable.', valeurs }
  const libelle = texte(formData.get('libelle'), 160)
  if (!libelle) return { erreur: 'Dis ce que c’est.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date.', valeurs }
  const compte = trouver(await listerComptes(), formData.get('compte'))
  if (!compte) return { erreur: 'Choisis le compte.', valeurs }
  const montant = lireSelon(formData.get('montant'), compte.devise)
  if (montant <= 0) return { erreur: 'Saisis le montant.', valeurs }

  const lue = String(formData.get('categorie') ?? '')
  const categorie = estCategorie(lue) ? lue : null
  // Modifier un frais déjà saisi : la même dépense, sur cette facture.
  const depense = String(formData.get('depense_id') ?? '')
  if (depense) {
    if (!estIdentifiant(depense)) return { erreur: 'Ce frais est introuvable.', valeurs }
    const maj = supabase.from('mouvements').update({ date, de: compte.id, montant, libelle, categorie }).eq('id', depense).eq('genre', 'depense')
    const { data, error } = await (devis ? maj.eq('devis_id', devis) : maj.eq('facture_id', facture)).select('id')
    if (error || !data?.length) return { erreur: 'Le frais n’a pas pu être modifié. Réessaie.', valeurs }
    if (devis) finirDevis(devis)
    finirFacture(facture)
  }
  const { error } = await supabase
    .from('mouvements')
    .insert({ date, genre: 'depense', de: compte.id, montant, libelle, facture_id: devis ? null : facture, devis_id: devis || null, categorie })
  if (error) return { erreur: 'Le frais n’a pas pu être ajouté. Réessaie.', valeurs }
  if (devis) finirDevis(devis)
  finirFacture(facture)
}

// « Lier une dépense déjà saisie » : les dépenses cochées, encore sans facture, visent maintenant cette facture.
export async function lierDepensesFacture(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const facture = String(formData.get('facture_id') ?? '')
  if (!(await factureValidee(supabase, facture))) return { erreur: 'Cette facture est introuvable.' }
  const ids = [...new Set(formData.getAll('depenses').map(String))].filter(estIdentifiant).slice(0, 200)
  if (!ids.length) return { erreur: 'Coche au moins une dépense.' }

  const { error } = await supabase.from('mouvements').update({ facture_id: facture }).in('id', ids).eq('genre', 'depense').is('facture_id', null)
  if (error) return { erreur: 'Les dépenses n’ont pas pu être liées. Réessaie.' }
  finirFacture(facture)
}

// « Retirer » un frais de la facture : la dépense reste dans la trésorerie, sans facture (elle peut se lier de nouveau).
export async function retirerFraisFacture(formData: FormData): Promise<void> {
  const { supabase, id: moi } = await utilisateur()
  const facture = String(formData.get('facture_id') ?? '')
  const depense = String(formData.get('depense_id') ?? '')
  if (!moi || !estIdentifiant(facture) || !estIdentifiant(depense)) return
  await supabase.from('mouvements').update({ facture_id: null }).eq('id', depense).eq('facture_id', facture)
  revalidatePath('/tresorerie', 'layout')
  revalidatePath(`/factures/${facture}`)
}
