'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { lireFactureLlc, listerComptesLlc } from '@/lib/donnees-llc'
import { listerComptes } from '@/lib/donnees-tresorerie'
import { listerProjets } from '@/lib/donnees-projets'
import { estAMoi } from '@/lib/fichiers'
import { lireCentimes, saisies, texte } from '@/lib/format'
import { estDeviseLlc, etatFactureLlc } from '@/lib/llc'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const lireDate = (v: FormDataEntryValue | null) => {
  const d = String(v ?? '')
  return DATE.test(d) ? d : null
}

// Après chaque enregistrement : la trésorerie de la LLC, ses factures, sa trésorerie à lui (« Reçu de la LLC ») et les projets.
function finir(vers = '/llc/tresorerie'): never {
  revalidatePath('/llc', 'layout')
  revalidatePath('/tresorerie', 'layout')
  revalidatePath('/projets', 'layout')
  redirect(vers)
}

// ---------- Les comptes de la LLC ----------

export async function ajouterCompteLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const nom = texte(formData.get('nom'), 80)
  if (!nom) return { erreur: 'Donne un nom au compte.', valeurs }
  const devise = String(formData.get('devise') ?? '')
  if (!estDeviseLlc(devise)) return { erreur: 'Choisis la devise du compte.', valeurs }
  const g = formData.get('genre')
  const genre = g === 'stripe' ? 'stripe' : g === 'especes' ? 'especes' : 'banque'
  const { error } = await supabase.from('llc_comptes').insert({
    nom,
    banque: genre === 'stripe' ? 'Stripe' : genre === 'especes' ? '' : texte(formData.get('banque'), 80),
    devise,
    genre,
    depart: lireCentimes(formData.get('travail')),
    solde_depart: lireCentimes(formData.get('solde')),
    depart_le: aujourdhui(),
  })
  if (error) return { erreur: 'Le compte n’a pas pu être ajouté. Réessaie.', valeurs }
  finir()
}

export async function modifierCompteLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const id = String(formData.get('id') ?? '')
  const compte = (await listerComptesLlc()).find((c) => c.id === id)
  if (!compte) return { erreur: 'Ce compte est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 80)
  if (!nom) return { erreur: 'Donne un nom au compte.', valeurs }
  const { error } = await supabase
    .from('llc_comptes')
    .update({
      nom,
      ...(compte.genre === 'banque' ? { banque: texte(formData.get('banque'), 80) } : {}),
      depart: lireCentimes(formData.get('travail')),
      solde_depart: lireCentimes(formData.get('solde')),
    })
    .eq('id', id)
  if (error) return { erreur: 'Le compte n’a pas pu être enregistré. Réessaie.', valeurs }
  finir(`/llc/tresorerie/${id}`)
}

// Le solde de la banque (ou chez Stripe), recopié par lui.
export async function mettreAJourSoldeLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const compteId = String(formData.get('compte_id') ?? '')
  if (!estIdentifiant(compteId)) return { erreur: 'Ce compte est introuvable.', valeurs }
  const date = lireDate(formData.get('date'))
  if (!date) return { erreur: 'Donne la date du solde.', valeurs }
  const saisi = String(formData.get('montant') ?? '').trim()
  if (!saisi) return { erreur: 'Donne le solde.', valeurs }
  const negatif = /^[-−]/.test(saisi)
  const montant = (negatif ? -1 : 1) * lireCentimes(saisi)
  const { error } = await supabase.from('llc_soldes').insert({ compte_id: compteId, date, montant })
  if (error) return { erreur: 'Le solde n’a pas pu être enregistré. Réessaie.', valeurs }
  finir(`/llc/tresorerie/${compteId}`)
}

// ---------- Les mouvements de la LLC ----------

// Entre deux comptes de la LLC, dans la même devise (par exemple, Stripe verse le reste sur la banque).
export async function enregistrerMouvementLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const date = lireDate(formData.get('date'))
  const montant = lireCentimes(formData.get('montant'))
  const de = String(formData.get('de') ?? '')
  const vers = String(formData.get('vers') ?? '')
  if (!date) return { erreur: 'Donne la date.', valeurs }
  if (!(montant > 0)) return { erreur: 'Donne le montant.', valeurs }
  const comptes = await listerComptesLlc()
  const a = comptes.find((c) => c.id === de)
  const b = comptes.find((c) => c.id === vers)
  if (!a || !b || a.id === b.id) return { erreur: 'Choisis deux comptes différents de la LLC.', valeurs }
  if (a.devise !== b.devise) return { erreur: 'Les deux comptes doivent être dans la même devise.', valeurs }
  const { error } = await supabase.from('llc_mouvements').insert({ date, genre: 'versement', de, vers, montant, libelle: texte(formData.get('note'), 160) })
  if (error) return { erreur: 'Le mouvement n’a pas pu être enregistré. Réessaie.', valeurs }
  finir()
}

// Ce que la LLC paie : une dépense, avec son projet quand il y en a plusieurs.
export async function enregistrerDepenseLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const date = lireDate(formData.get('date'))
  const montant = lireCentimes(formData.get('montant'))
  const de = String(formData.get('de') ?? '')
  const libelle = texte(formData.get('libelle'), 160)
  if (!libelle) return { erreur: 'Dis ce que c’est.', valeurs }
  if (!date) return { erreur: 'Donne la date.', valeurs }
  if (!(montant > 0)) return { erreur: 'Donne le montant.', valeurs }
  if (!(await listerComptesLlc()).some((c) => c.id === de)) return { erreur: 'Choisis le compte de la LLC.', valeurs }
  const projetId = String(formData.get('projet_id') ?? '')
  if (projetId && !(await listerProjets()).some((p) => p.id === projetId)) return { erreur: 'Ce projet est introuvable.', valeurs }
  const { error } = await supabase.from('llc_mouvements').insert({ date, genre: 'depense', de, montant, libelle, ...(projetId ? { projet_id: projetId } : {}) })
  if (error) return { erreur: 'La dépense n’a pas pu être enregistrée. Réessaie.', valeurs }
  finir()
}

// « La LLC te verse » : d'un compte de la LLC vers un de tes comptes, dans la même devise.
export async function enregistrerVerse(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const date = lireDate(formData.get('date'))
  const montant = lireCentimes(formData.get('montant'))
  const de = String(formData.get('de') ?? '')
  const versToi = String(formData.get('vers_toi') ?? '')
  if (!date) return { erreur: 'Donne la date.', valeurs }
  if (!(montant > 0)) return { erreur: 'Donne le montant.', valeurs }
  const [comptesLlc, siens] = await Promise.all([listerComptesLlc(), listerComptes()])
  const a = comptesLlc.find((c) => c.id === de)
  const b = siens.find((c) => c.id === versToi)
  if (!a) return { erreur: 'Choisis le compte de la LLC.', valeurs }
  if (!b) return { erreur: 'Choisis ton compte.', valeurs }
  if (a.devise !== b.devise) return { erreur: 'Ton compte doit être dans la même devise que celui de la LLC.', valeurs }
  const { error } = await supabase.from('llc_mouvements').insert({ date, genre: 'verse', de, vers_toi: versToi, montant, libelle: texte(formData.get('note'), 160) })
  if (error) return { erreur: 'Le versement n’a pas pu être enregistré. Réessaie.', valeurs }
  finir()
}

// ---------- Le paiement d'une facture de la LLC ----------

export async function enregistrerPaiementLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const facture = await lireFactureLlc(String(formData.get('facture_id') ?? ''))
  if (!facture || facture.statut !== 'validee') return { erreur: 'Cette facture est introuvable.', valeurs }
  const lu = formData.get('mode')
  const mode = lu === 'virement' ? 'virement' : lu === 'especes' ? 'especes' : lu === 'cheque' ? 'cheque' : 'stripe'
  // Un chèque (30/12/2026) : son numéro et sa banque, et la photo prise par le scan (facultative, comme à l'auto-entreprise).
  const cheque =
    mode === 'cheque'
      ? { cheque_numero: texte(formData.get('cheque_numero'), 40), cheque_banque: texte(formData.get('cheque_banque'), 80), justificatif: texte(formData.get('justificatif'), 300) }
      : {}
  if (mode === 'cheque' && (!cheque.cheque_numero || !cheque.cheque_banque)) return { erreur: 'Donne le numéro du chèque et sa banque.', valeurs }
  if (cheque.justificatif && !estAMoi(cheque.justificatif, moi)) return { erreur: 'La photo du chèque est introuvable. Scanne-le à nouveau.', valeurs }
  const date = lireDate(formData.get('date'))
  const montant = lireCentimes(formData.get('montant'))
  const frais = mode === 'stripe' ? lireCentimes(formData.get('frais')) : 0
  const compteId = String(formData.get('compte_id') ?? '')
  if (!date) return { erreur: 'Donne la date du paiement.', valeurs }
  if (!(montant > 0)) return { erreur: 'Donne le montant payé.', valeurs }
  const { reste } = etatFactureLlc(facture, aujourdhui())
  if (montant > reste) return { erreur: 'Le montant dépasse ce qui reste à payer sur cette facture.', valeurs }
  if (frais >= montant) return { erreur: 'Les frais doivent être plus petits que le montant payé.', valeurs }
  const compte = (await listerComptesLlc()).find((c) => c.id === compteId)
  if (!compte) return { erreur: 'Choisis le compte de la LLC où arrive le paiement.', valeurs }
  if (compte.devise !== facture.devise) return { erreur: 'Le compte doit être dans la devise de la facture.', valeurs }
  const { error } = await supabase.from('llc_paiements').insert({ facture_id: facture.id, compte_id: compte.id, mode, date, montant, frais, ...cheque })
  if (error) return { erreur: 'Le paiement n’a pas pu être enregistré. Réessaie.', valeurs }
  finir(`/llc/factures/${facture.id}`)
}
