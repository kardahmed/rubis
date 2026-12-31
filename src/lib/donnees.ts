import { cache } from 'react'
import { bornesTrimestre, depenseDe } from './ads'
import { calculDe, consomme as consommeDe, nomBudget } from './budgets'
import { createClient } from './supabase/server'
import { typerDemande, type DemandePlan, type LigneHistorique } from './demandes-plan'
import { typerPlan, type CampagnePlan, type EtatPlan, type NiveauPlan } from './plan-agence'
import { lireContenu, lireEntree, type ContenuDevis, type EntreeHistorique, type SuiviDevis } from './versions'
import type { AccesPlateforme } from './acces'
import type {
  Abonnement,
  Annuel,
  Augmentation,
  Avoir,
  Budget,
  Campagne,
  Client,
  Combinaison,
  ComptePub,
  Demande,
  CoutPeriode,
  Depense,
  DerniersPrix,
  Groupe,
  Frais,
  Devis,
  DevisResume,
  Espace,
  Facture,
  FactureResume,
  Ligne,
  Paiement,
  PaiementJournal,
  Profil,
  Service,
} from './types'
import type { Reperes } from './controles'
import { lirePlan } from './plan'

// Lecture des données. La base ne rend que les lignes de la personne connectée (règles RLS).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const estIdentifiant = (id: string) => UUID.test(id)

const CLIENT =
  'id,type,nom,nif,nis,rc,article_imposition,contact,adresse,telephone,email,groupe_id,mode_paiement,acces,budget_ads,gestion,gestion_pct,plan_agence,voit_adsets,indicateurs_caches,retour_vise,plateformes,tracking_ok_le,agence_id,ajoute_par_agence,drive_dossier_id,drive_partage,drive_erreur,en_llc,created_at'
const SERVICE = 'id,code,nom,description,prix,facturation,service_elements(id,nom,prix_an,cout_an,position)'

type LigneService = Omit<Service, 'service_elements'> & {
  service_elements: (Service['service_elements'][number] & { position: number })[]
}
const ranger = (s: LigneService): Service => ({
  ...s,
  service_elements: [...s.service_elements].sort((a, b) => a.position - b.position),
})

// Mes clients. Les clients d'une agence n'y sont pas : ils se rangent sous elle, sur sa fiche.
export async function listerClients(): Promise<Client[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('clients').select(CLIENT).is('agence_id', null).order('nom')
  if (error) throw new Error(`Lecture des clients : ${error.message}`)
  return data as Client[]
}

export async function lireClient(id: string): Promise<Client | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('clients').select(CLIENT).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du client : ${error.message}`)
  return data as Client | null
}

// Groupes de sociétés, par nom.
// L'espace d'un client : son invitation et sa première connexion. Rien tant qu'il n'est pas invité.
export async function lireEspace(clientId: string): Promise<Espace | null> {
  if (!estIdentifiant(clientId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('espaces').select('client_id,email,invite_le,connecte_le,jeton_jusqua').eq('client_id', clientId).maybeSingle()
  if (error) throw new Error(`Lecture de l’espace client : ${error.message}`)
  if (data) return data as Espace
  // Un seul espace par groupe (21/12/2026) : celui ouvert depuis une autre société de son groupe vaut pour elle.
  const client = await lireClient(clientId)
  if (!client?.groupe_id) return null
  const autres = (await listerClientsDuGroupe(client.groupe_id)).map((c) => c.id).filter((id) => id !== clientId)
  if (!autres.length) return null
  const { data: du, error: echec } = await supabase.from('espaces').select('client_id,email,invite_le,connecte_le,jeton_jusqua').in('client_id', autres).order('invite_le').limit(1)
  if (echec) throw new Error(`Lecture de l’espace client : ${echec.message}`)
  return ((du as Espace[] | null) ?? [])[0] ?? null
}

// Le partage des accès d'un client, plateforme par plateforme.
export async function listerAcces(clientId: string): Promise<AccesPlateforme[]> {
  if (!estIdentifiant(clientId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('acces_plateformes').select('plateforme,fait_le,recu_le').eq('client_id', clientId)
  if (error) throw new Error(`Lecture des accès : ${error.message}`)
  return data as AccesPlateforme[]
}

export async function listerGroupes(): Promise<Groupe[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('groupes').select('id,nom').order('nom')
  if (error) throw new Error(`Lecture des groupes : ${error.message}`)
  return data as Groupe[]
}

export async function lireGroupe(id: string): Promise<Groupe | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('groupes').select('id,nom').eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du groupe : ${error.message}`)
  return data as Groupe | null
}

// Les sociétés d'un groupe.
export async function listerClientsDuGroupe(groupeId: string): Promise<Client[]> {
  if (!estIdentifiant(groupeId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('clients').select(CLIENT).eq('groupe_id', groupeId).order('nom')
  if (error) throw new Error(`Lecture des sociétés du groupe : ${error.message}`)
  return data as Client[]
}

// Les sociétés qu'on peut facturer pour un client : lui d'abord, puis les autres sociétés de son groupe.
export async function societesDuGroupe(clientId: string): Promise<Client[]> {
  const client = await lireClient(clientId)
  if (!client) return []
  const autres = client.groupe_id ? (await listerClientsDuGroupe(client.groupe_id)).filter((c) => c.id !== client.id) : []
  return [client, ...autres]
}

export async function listerServices(): Promise<Service[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('services').select(SERVICE).order('code').order('nom')
  if (error) throw new Error(`Lecture des services : ${error.message}`)
  return (data as LigneService[]).map(ranger)
}

// Le dernier prix fait à chaque client pour chaque service du catalogue (demandé le 27/12/2026) : le prix ne vient plus
// du catalogue, il dépend du client. On lit ses devis envoyés, en négociation ou acceptés, et ceux des autres sociétés
// de son groupe, du plus récent au plus ancien : la première ligne trouvée pour un service donne le prix et la description.
// `sauf` : le devis ouvert, qui ne sert pas de repère à lui-même.
export async function lireDerniersPrix(sauf?: string): Promise<DerniersPrix> {
  const supabase = await createClient()
  let requete = supabase
    .from('devis')
    .select('id,numero,client_id,date')
    .in('statut', ['envoye', 'negociation', 'accepte'])
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
  if (sauf && estIdentifiant(sauf)) requete = requete.neq('id', sauf)
  const [{ data: devis, error }, { data: clients, error: erreurClients }] = await Promise.all([
    requete,
    supabase.from('clients').select('id,groupe_id').is('agence_id', null),
  ])
  if (error) throw new Error(`Lecture des derniers prix : ${error.message}`)
  if (erreurClients) throw new Error(`Lecture des derniers prix : ${erreurClients.message}`)
  if (!devis?.length) return {}
  const { data: lignes, error: erreurLignes } = await supabase
    .from('devis_lignes')
    .select('devis_id,service_id,prix_unitaire,description')
    .in(
      'devis_id',
      devis.map((d) => d.id),
    )
    .not('service_id', 'is', null)
    .gt('prix_unitaire', 0)
    .order('position')
  if (erreurLignes) throw new Error(`Lecture des derniers prix : ${erreurLignes.message}`)
  const parDevis = new Map<string, { service_id: string; prix_unitaire: number; description: string }[]>()
  for (const l of (lignes ?? []) as { devis_id: string; service_id: string; prix_unitaire: number; description: string }[]) {
    const liste = parDevis.get(l.devis_id) ?? []
    liste.push(l)
    parDevis.set(l.devis_id, liste)
  }
  const tous = (clients ?? []) as { id: string; groupe_id: string | null }[]
  const resultat: DerniersPrix = {}
  for (const c of tous) {
    const proches = new Set(tous.filter((x) => x.id === c.id || (c.groupe_id && x.groupe_id === c.groupe_id)).map((x) => x.id))
    const carte: DerniersPrix[string] = {}
    for (const d of devis as { id: string; numero: string; client_id: string; date: string }[]) {
      if (!proches.has(d.client_id)) continue
      for (const l of parDevis.get(d.id) ?? [])
        if (!carte[l.service_id]) carte[l.service_id] = { prix: l.prix_unitaire, description: l.description, numero: d.numero, date: d.date }
    }
    if (Object.keys(carte).length) resultat[c.id] = carte
  }
  return resultat
}

export async function lireService(id: string): Promise<Service | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('services').select(SERVICE).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du service : ${error.message}`)
  return data ? ranger(data as LigneService) : null
}

// Mes informations : la ligne enregistrée, ou les valeurs de départ tant que rien n'est enregistré.
async function lireProfilLu(): Promise<Profil> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('profil').select('*').maybeSingle()
  if (error) throw new Error(`Lecture de mes informations : ${error.message}`)
  if (data) {
    const p = data as Profil
    return {
      ...p,
      taux_dollar: p.taux_dollar === null ? null : Number(p.taux_dollar),
      taux_euro: p.taux_euro === null || p.taux_euro === undefined ? null : Number(p.taux_euro),
      cout_dollar: p.cout_dollar === null || p.cout_dollar === undefined ? null : Number(p.cout_dollar),
      frais_transaction: Number(p.frais_transaction ?? 0),
      marge_refacturation: Number(p.marge_refacturation ?? 0),
      partenaires: p.partenaires ?? {},
    }
  }
  const annee = new Date().getFullYear()
  return {
    nom: '',
    activite: '',
    adresse: '',
    telephone: '',
    email: '',
    nif: '',
    nin: '',
    article_imposition: '',
    carte_numero: '',
    carte_valide: null,
    activites: [],
    banque: '',
    rib: '',
    ordre_cheque: '',
    timbre_1: 1,
    timbre_2: 1.5,
    timbre_3: 2,
    prefixe_devis: `DEV ${annee}-`,
    prochain_devis: 1,
    prefixe_facture: `FAC ${annee}-`,
    prochain_facture: 1,
    prefixe_avoir: `AV ${annee}-`,
    prochain_avoir: 1,
    prefixe_bc: `BC ${annee}-`,
    prochain_bc: 1,
    limites_ads: { Meta: [null, 50], TikTok: [999, 50], 'Google Ads': [20000, 50], Snapchat: [250, 100], LinkedIn: [2000, 100], YouTube: [20000, 50] },
    partenaires: {},
    mention_tva: 'TVA non applicable, régime de l’auto-entrepreneur (IFU)',
    validite_jours: 30,
    acompte_pct: 50,
    delai_jours: 15,
    alerte_jours: 30,
    alerte_budget_jours: 7,
    logo: '',
    ifu_taux: 0.5,
    ifu_minimum: 10000,
    casnos: 24000,
    plafond: 5_000_000,
    taux_dollar: null,
    taux_euro: null,
    cout_dollar: null,
    frais_transaction: 0,
    marge_refacturation: 0,
  }
}

// ---------- Devis ----------

const LIGNE = 'service_id,designation,description,quantite,unite,prix_unitaire,remise_type,remise_valeur,brut,remise,net'

// Les nombres à virgule de la base arrivent parfois en texte : on les remet en nombres.
const enLigne = (l: Ligne): Ligne => ({ ...l, quantite: Number(l.quantite), remise_valeur: Number(l.remise_valeur) })

// Tous les devis, ou ceux d'un seul client.
export async function listerDevis(clientId?: string): Promise<DevisResume[]> {
  const supabase = await createClient()
  let demande = supabase.from('devis_vue').select('*')
  if (clientId) demande = demande.eq('client_id', clientId)
  const { data, error } = await demande.order('date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des devis : ${error.message}`)
  return data as DevisResume[]
}

export async function lireDevis(id: string): Promise<Devis | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const [devis, lignes, annuels, plan] = await Promise.all([
    supabase.from('devis_vue').select('*').eq('id', id).maybeSingle(),
    supabase.from('devis_lignes').select(LIGNE).eq('devis_id', id).order('position'),
    supabase.from('devis_annuels').select('nom,prix_an,cout_an').eq('devis_id', id).order('position'),
    supabase.from('devis').select('plan').eq('id', id).maybeSingle(),
  ])
  const erreur = devis.error ?? lignes.error ?? annuels.error ?? plan.error
  if (erreur) throw new Error(`Lecture du devis : ${erreur.message}`)
  if (!devis.data) return null
  return {
    ...(devis.data as DevisResume),
    remise_valeur: Number((devis.data as DevisResume).remise_valeur ?? 0),
    lignes: (lignes.data as Ligne[]).map(enLigne),
    annuels: annuels.data as Annuel[],
    plan: lirePlan(plan.data?.plan),
  }
}

// Les versions envoyées d'un devis, le contenu de la dernière et son historique (du plus ancien au plus récent).
export async function lireSuiviDevis(id: string): Promise<SuiviDevis> {
  if (!estIdentifiant(id)) return { versions: [], derniere: null, historique: [] }
  const supabase = await createClient()
  const [versions, derniere, historique] = await Promise.all([
    supabase.from('devis_versions').select('numero,envoyee_le,total').eq('devis_id', id).order('numero'),
    supabase.from('devis_versions').select('contenu').eq('devis_id', id).order('numero', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('devis_historique').select('id,quand,type,version,details').eq('devis_id', id).order('quand').order('id'),
  ])
  const erreur = versions.error ?? derniere.error ?? historique.error
  if (erreur) throw new Error(`Lecture du suivi du devis : ${erreur.message}`)
  return {
    versions: (versions.data ?? []).map((v) => ({ numero: Number(v.numero), envoyee_le: String(v.envoyee_le), total: Number(v.total) })),
    derniere: lireContenu(derniere.data?.contenu),
    historique: (historique.data ?? []).map(lireEntree).filter((e): e is EntreeHistorique => e !== null),
  }
}

// Le contenu figé d'une version envoyée.
export async function lireVersionDevis(id: string, numero: number): Promise<ContenuDevis | null> {
  if (!estIdentifiant(id) || !Number.isInteger(numero) || numero < 1) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('devis_versions').select('contenu').eq('devis_id', id).eq('numero', numero).maybeSingle()
  if (error) throw new Error(`Lecture d’une version du devis : ${error.message}`)
  return lireContenu(data?.contenu)
}

// Le numéro de version que porte le devis tel qu'il est enregistré : celui de la dernière version envoyée,
// ou le suivant quand des changements attendent d'être envoyés. Aucun avant le premier envoi.
export async function versionActuelleDevis(id: string): Promise<number | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const [nombre, aJour] = await Promise.all([
    supabase.from('devis_versions').select('numero', { count: 'exact', head: true }).eq('devis_id', id),
    supabase.rpc('devis_a_jour', { p_devis: id }),
  ])
  if (nombre.error || aJour.error) throw new Error('Lecture des versions du devis impossible')
  const n = nombre.count ?? 0
  return n === 0 ? null : aJour.data === false ? n + 1 : n
}

// ---------- Factures et paiements ----------

const PAIEMENT =
  'id,facture_id,date,libelle,mode,montant,timbre,cheque_numero,cheque_banque,cheque_date,justificatif,cheque_statut,depot_date,depot_banque,depot_justificatif,encaisse_date,rejet_date,rejet_motif,rejet_justificatif'

// Les factures validées, ou celles d'un seul client ou d'un seul devis.
// Les brouillons n'ont pas de numéro et ne comptent dans aucun total : ils ne viennent que si on les demande.
export async function listerFactures(filtre: { clientId?: string; clientIds?: string[]; devisId?: string; brouillons?: boolean } = {}): Promise<FactureResume[]> {
  const supabase = await createClient()
  let demande = supabase.from('factures_vue').select('*')
  if (filtre.clientId) demande = demande.eq('client_id', filtre.clientId)
  if (filtre.clientIds) demande = demande.in('client_id', filtre.clientIds.length ? filtre.clientIds : ['00000000-0000-0000-0000-000000000000'])
  if (filtre.devisId) demande = demande.eq('devis_id', filtre.devisId)
  if (!filtre.brouillons) demande = demande.eq('statut', 'validee')
  const { data, error } = await demande.order('date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des factures : ${error.message}`)
  return data as FactureResume[]
}

// Repères des factures validées pour les vérifications avant validation : total facturé par année, dernière facture.
export async function reperesFactures(): Promise<Pick<Reperes, 'parAnnee' | 'derniere'>> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('factures_vue')
    .select('id, numero, date, total, avoir')
    .eq('statut', 'validee')
    .order('date', { ascending: false })
    .order('numero', { ascending: false })
  if (error) throw new Error(`Lecture des factures : ${error.message}`)
  const lignes = data as { id: string; numero: string; date: string; total: number; avoir: number }[]
  // Une facture rattachée à une autre année compte dans celle-là (14/12/2026).
  const { data: rattachees } = await supabase.from('factures').select('id,exercice').not('exercice', 'is', null)
  const exercices = new Map(((rattachees ?? []) as { id: string; exercice: number }[]).map((f) => [f.id, String(f.exercice)]))
  const parAnnee: Record<string, number> = {}
  for (const f of lignes) {
    const annee = exercices.get(f.id) ?? f.date.slice(0, 4)
    parAnnee[annee] = (parAnnee[annee] ?? 0) + Number(f.total) - Number(f.avoir ?? 0)
  }
  return { parAnnee, derniere: lignes[0] ? { numero: lignes[0].numero, date: lignes[0].date } : null }
}

// Les vérifications avant validation, prêtes pour l'éditeur de facture.
export async function reperesValidation(profil: Profil): Promise<Reperes> {
  const { parAnnee, derniere } = await reperesFactures()
  const { nom, nif, nin, carte_numero, adresse, rib } = profil
  return { profil: { nom, nif, nin, carte_numero, adresse, rib }, plafond: profil.plafond, parAnnee, derniere }
}

export async function lireFacture(id: string): Promise<Facture | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const [facture, lignes, paiements, avoirs] = await Promise.all([
    supabase.from('factures_vue').select('*').eq('id', id).maybeSingle(),
    supabase.from('facture_lignes').select(LIGNE).eq('facture_id', id).order('position'),
    supabase.from('paiements').select(PAIEMENT).eq('facture_id', id).order('date').order('created_at'),
    supabase.from('avoirs').select('id,facture_id,numero,date,montant,motif').eq('facture_id', id).order('created_at'),
  ])
  const erreur = facture.error ?? lignes.error ?? paiements.error ?? avoirs.error
  if (erreur) throw new Error(`Lecture de la facture : ${erreur.message}`)
  if (!facture.data) return null
  return {
    ...(facture.data as FactureResume),
    lignes: (lignes.data as Ligne[]).map(enLigne),
    paiements: paiements.data as Paiement[],
    avoirs: avoirs.data as Avoir[],
  }
}

// Paiements reçus entre deux dates, du plus récent au plus ancien, avec leur facture et leur client.
export async function listerPaiements(depuis: string, jusqu: string): Promise<PaiementJournal[]> {
  const supabase = await createClient()
  // Une facture rattachée à une autre année (14/12/2026) : ses paiements comptent le 31 décembre de cette année-là.
  const { data: rattachees } = await supabase.from('factures').select('id,exercice,date').not('exercice', 'is', null)
  // L'année de la facture : ses paiements comptent à la date de la facture ; une autre année : au 31 décembre de celle-là.
  const exercices = new Map(((rattachees ?? []) as { id: string; exercice: number; date: string }[]).map((f) => [f.id, String(f.exercice) === f.date.slice(0, 4) ? f.date : `${f.exercice}-12-31`]))
  const [{ data, error }, autres] = await Promise.all([
    supabase
      .from('paiements_vue')
      .select(`${PAIEMENT},facture_numero,client_id,client_nom`)
      .gte('date', depuis)
      .lte('date', jusqu)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
    exercices.size
      ? supabase.from('paiements_vue').select(`${PAIEMENT},facture_numero,client_id,client_nom`).in('facture_id', [...exercices.keys()])
      : Promise.resolve({ data: [] }),
  ])
  if (error) throw new Error(`Lecture des paiements : ${error.message}`)
  const compte = (p: PaiementJournal) => {
    const jour = p.facture_id ? exercices.get(p.facture_id) : undefined
    return jour && p.date < jour ? { ...p, date: jour } : jour && p.date.slice(0, 4) !== jour.slice(0, 4) ? { ...p, date: jour } : p
  }
  const tous = [...(data as PaiementJournal[]).filter((p) => !(p.facture_id && exercices.has(p.facture_id))), ...((autres.data ?? []) as PaiementJournal[]).map(compte)]
    .filter((p) => p.date >= depuis && p.date <= jusqu)
    .sort((x, y) => y.date.localeCompare(x.date))
  // Un chèque rejeté par la banque n'a pas été encaissé.
  return tous.filter((p) => p.cheque_statut !== 'rejete')
}

// Un paiement, avec sa facture et son client.
export async function lirePaiement(id: string): Promise<PaiementJournal | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('paiements_vue').select(`${PAIEMENT},facture_numero,client_id,client_nom`).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du paiement : ${error.message}`)
  return data as PaiementJournal | null
}

// ---------- Abonnements clients ----------

// Tous les abonnements, ou ceux d'un seul client, de l'échéance la plus proche à la plus lointaine.
// Les montants numeric peuvent arriver en texte : on les remet en nombres.
const n = (x: unknown) => (x === null || x === undefined ? null : Number(x))
const chiffresAbonnement = (a: Abonnement): Abonnement => ({
  ...a,
  prix: Number(a.prix),
  cout: Number(a.cout),
  elements: a.elements.map((e) => ({
    ...e,
    prix_an: n(e.prix_an),
    cout_an: Number(e.cout_an ?? 0),
    achat: Number(e.achat),
    transaction: Number(e.transaction),
    prix: Number(e.prix),
    marge: Number(e.marge),
    prix_da: n(e.prix_da),
    cout_da: n(e.cout_da),
  })),
})

export async function listerAbonnements(clientId?: string): Promise<Abonnement[]> {
  const supabase = await createClient()
  let demande = supabase.from('abonnements_vue').select('*')
  if (clientId) demande = demande.eq('client_id', clientId)
  const { data, error } = await demande.order('echeance')
  if (error) throw new Error(`Lecture des abonnements : ${error.message}`)
  return (data as Abonnement[]).map(chiffresAbonnement)
}

export async function lireAbonnement(id: string): Promise<Abonnement | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('abonnements_vue').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture de l’abonnement : ${error.message}`)
  return data ? chiffresAbonnement(data as Abonnement) : null
}

// ---------- Mes frais ----------

const FRAIS = 'id,nom,rythme,montant,prochain_paiement,devise,client_id,renouvellement_auto'
const chiffresFrais = (f: Frais): Frais => ({ ...f, montant: Number(f.montant) })

export async function listerFrais(): Promise<Frais[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('frais').select(FRAIS).order('nom')
  if (error) throw new Error(`Lecture des frais : ${error.message}`)
  return (data as Frais[]).map(chiffresFrais)
}

export async function lireFrais(id: string): Promise<Frais | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('frais').select(FRAIS).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du frais : ${error.message}`)
  return data ? chiffresFrais(data as Frais) : null
}

// Dépenses réelles d'une année, de la plus récente à la plus ancienne.
export async function listerDepenses(annee: number): Promise<Depense[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('depenses')
    .select('id,date,libelle,marchand,montant,categorie')
    // Mes frais compte en DA : les frais d'un relevé en devises restent sur leur compte.
    .eq('devise', 'DZD')
    .gte('date', `${annee}-01-01`)
    .lte('date', `${annee}-12-31`)
    .order('date', { ascending: false })
  if (error) throw new Error(`Lecture des dépenses : ${error.message}`)
  return (data as Depense[]).map((d) => ({ ...d, montant: Number(d.montant) }))
}

// ---------- Fiscalité ----------

// Année du premier encaissement enregistré, pour proposer les exercices. null tant qu'il n'y en a aucun.
export async function premierExercice(): Promise<number | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('paiements').select('date').order('date').limit(1)
  if (error) throw new Error(`Lecture des paiements : ${error.message}`)
  const date = (data as { date: string }[])[0]?.date
  return date ? Number(date.slice(0, 4)) : null
}

// Démarches déjà faites dans l'exercice : type -> date.
export async function lireDeclarations(exercice: number): Promise<Record<string, string>> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('declarations').select('type,fait_le').eq('exercice', exercice)
  if (error) throw new Error(`Lecture des déclarations : ${error.message}`)
  return Object.fromEntries((data as { type: string; fait_le: string }[]).map((d) => [d.type, d.fait_le]))
}

// ---------- Budgets Ads ----------

// La facture jointe est celle d'avance : un budget tient à deux factures (celle d'avance, et celle qui règle un bon de commande
// terminé), le lien est donc nommé. Toutes les colonnes sont demandées, puis seules celles d'un budget sont gardées.
const BUDGET = '*,factures!budgets_facture_id_fkey(numero)'
type LigneBudget = Omit<Budget, 'facture_numero' | 'termine_le' | 'facture_fin_id' | 'cree_par_client' | 'refus_motif' | 'repondu_le'> & {
  termine_le?: string | null
  facture_fin_id?: string | null
  cree_par_client?: boolean
  refus_motif?: string
  repondu_le?: string | null
  created_at?: string
  factures: { numero: string | null } | null
}
const versBudget = (b: LigneBudget): Budget => ({
  id: b.id,
  client_id: b.client_id,
  genre: b.genre,
  numero: b.numero,
  facture_id: b.facture_id,
  facture_numero: b.factures?.numero ?? null,
  date: b.date,
  budget: b.budget,
  commission_pct: Number(b.commission_pct ?? 0),
  part_pct: Number(b.part_pct ?? 0),
  taux: Number(b.taux ?? 0),
  transaction_pct: Number(b.transaction_pct ?? 0),
  etat: b.etat,
  termine_le: b.termine_le ?? null,
  facture_fin_id: b.facture_fin_id ?? null,
  cree_par_client: b.cree_par_client ?? false,
  refus_motif: b.refus_motif ?? '',
  repondu_le: b.repondu_le ?? null,
})

// Les budgets Ads d'un client (bons de commande ou budgets payés d'avance), du plus récent au plus ancien.
export async function listerBudgets(clientId: string): Promise<Budget[]> {
  if (!estIdentifiant(clientId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('budgets').select(BUDGET).eq('client_id', clientId).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des budgets : ${error.message}`)
  return (data as unknown as LigneBudget[]).map(versBudget)
}

// Mes combinaisons enregistrées (commission et part dépensée en pub), dans l'ordre où je les ai créées.
export async function listerCombinaisons(): Promise<Combinaison[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('combinaisons').select('id,commission_pct,part_pct').order('created_at')
  if (error) throw new Error(`Lecture des combinaisons : ${error.message}`)
  return (data as Combinaison[]).map((c) => ({ id: c.id, commission_pct: Number(c.commission_pct), part_pct: Number(c.part_pct) }))
}

// Les factures payées d'un client qui peuvent ouvrir un budget payé d'avance. Un devis payé en plusieurs factures (ses
// tranches, parfois au nom d'une autre société du groupe) compte en entier : « avec » donne ses autres factures payées,
// « ensemble » le total de toutes. Le budget et sa commission doivent tenir dans cet ensemble. Un devis n'ouvre qu'un budget.
export type FactureAvance = { id: string; numero: string; date: string; total: number; avec: { numero: string; total: number }[]; ensemble: number }
export async function listerFacturesAvance(clientId: string): Promise<FactureAvance[]> {
  if (!estIdentifiant(clientId)) return []
  const supabase = await createClient()
  type F = { id: string; numero: string; date: string; total: number; reste: number; avoir: number; statut: string; devis_id: string | null }
  const VUE = 'id,numero,date,total,reste,avoir,statut,devis_id'
  const payee = (f: F) => f.statut === 'validee' && f.total > 0 && f.reste <= 0 && !f.avoir
  const miennes = await supabase.from('factures_vue').select(VUE).eq('client_id', clientId).eq('statut', 'validee').order('date', { ascending: false })
  if (miennes.error) throw new Error(`Lecture des factures d’avance : ${miennes.error.message}`)
  const liste = miennes.data as F[]
  const devis = [...new Set(liste.map((f) => f.devis_id).filter((d): d is string => Boolean(d)))]
  const [soeurs, remplacees, budgets] = await Promise.all([
    devis.length ? supabase.from('factures_vue').select(VUE).in('devis_id', devis) : null,
    supabase.from('factures').select('id').not('remplacee_par', 'is', null),
    supabase.from('budgets').select('facture_id').not('facture_id', 'is', null),
  ])
  if (soeurs?.error) throw new Error(`Lecture des factures du même devis : ${soeurs.error.message}`)
  if (remplacees.error) throw new Error(`Lecture des factures remplacées : ${remplacees.error.message}`)
  if (budgets.error) throw new Error(`Lecture des budgets : ${budgets.error.message}`)
  const horsJeu = new Set((remplacees.data as { id: string }[]).map((f) => f.id))
  const prises = new Set((budgets.data as { facture_id: string }[]).map((b) => b.facture_id))
  const duDevis = (soeurs?.data ?? []) as F[]
  const libres = liste.filter((f) => payee(f) && !horsJeu.has(f.id))
  return libres.flatMap((f) => {
    const meme = f.devis_id ? duDevis.filter((x) => x.devis_id === f.devis_id && x.id !== f.id) : []
    // Le devis a déjà son budget, sur cette facture ou sur une autre : rien à ouvrir.
    if (prises.has(f.id) || meme.some((x) => prises.has(x.id))) return []
    // Deux factures du même devis au nom de ce client : un seul choix, sur la première.
    if (f.devis_id && libres.some((x) => x.devis_id === f.devis_id && x.numero.localeCompare(f.numero, 'fr') < 0)) return []
    const avec = meme.filter((x) => payee(x) && !horsJeu.has(x.id)).sort((a, b) => a.numero.localeCompare(b.numero, 'fr'))
    return [{ id: f.id, numero: f.numero, date: f.date, total: f.total, avec: avec.map((x) => ({ numero: x.numero, total: x.total })), ensemble: f.total + avec.reduce((t, x) => t + x.total, 0) }]
  })
}

// Les factures qui paient ensemble un budget payé d'avance : celle du budget, et les autres factures payées du même devis.
// « payee_le » : le jour du dernier paiement reçu pour cette facture.
export type FacturePayee = { id: string; numero: string; total: number; payee_le: string | null }
export async function lireFacturesDuBudget(factureId: string | null): Promise<FacturePayee[]> {
  if (!factureId || !estIdentifiant(factureId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('factures_de_l_avance', { p_facture: factureId })
  if (error) throw new Error(`Lecture des factures du budget : ${error.message}`)
  const factures = (data as { id: string; numero: string; total: number }[]).sort((a, b) => a.numero.localeCompare(b.numero, 'fr'))
  if (!factures.length) return []
  const paiements = await supabase.from('paiements').select('facture_id,date,cheque_statut').in('facture_id', factures.map((f) => f.id))
  if (paiements.error) throw new Error(`Lecture des paiements du budget : ${paiements.error.message}`)
  const recus = (paiements.data as { facture_id: string; date: string; cheque_statut: string | null }[]).filter((p) => p.cheque_statut !== 'rejete')
  return factures.map((f) => ({
    id: f.id,
    numero: f.numero,
    total: Number(f.total),
    payee_le: recus.filter((p) => p.facture_id === f.id).reduce<string | null>((d, p) => (d && d > p.date ? d : p.date), null),
  }))
}

// Mes budgets ouverts, tous clients réunis, du plus récent au plus ancien, avec le nom du client.
export async function listerBudgetsOuverts(): Promise<(Budget & { client_nom: string })[]> {
  const supabase = await createClient()
  const [budgets, clients] = await Promise.all([
    supabase.from('budgets').select(BUDGET).eq('etat', 'ouvert').order('created_at', { ascending: false }),
    supabase.from('clients').select('id,nom'),
  ])
  if (budgets.error) throw new Error(`Lecture des budgets : ${budgets.error.message}`)
  if (clients.error) throw new Error(`Lecture des clients : ${clients.error.message}`)
  const noms = new Map((clients.data as { id: string; nom: string }[]).map((c) => [c.id, c.nom]))
  return (budgets.data as unknown as LigneBudget[]).map((b) => ({ ...versBudget(b), client_nom: noms.get(b.client_id) ?? '' }))
}

// Les augmentations d'un bon de commande, de la plus ancienne à la plus récente.
export async function listerAugmentations(budgetId: string): Promise<Augmentation[]> {
  if (!estIdentifiant(budgetId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('budgets_augmentations').select('id,date,ancien,nouveau').eq('budget_id', budgetId).order('created_at')
  if (error) throw new Error(`Lecture des augmentations : ${error.message}`)
  return data as Augmentation[]
}

// Une facture validée, en bref : pour dire où en est la facture d'un budget.
export type FactureBreve = { id: string; numero: string; date: string; total: number; paye: number; reste: number; avoir: number }
export async function lireFactureBreve(id: string | null): Promise<FactureBreve | null> {
  if (!id || !estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('factures_vue').select('id,numero,date,total,paye,reste,avoir').eq('id', id).eq('statut', 'validee').maybeSingle()
  if (error) throw new Error(`Lecture de la facture : ${error.message}`)
  return data as FactureBreve | null
}

// Les factures validées d'un client qui peuvent régler un bon de commande terminé : celles qui ne tiennent encore à aucun budget.
export async function listerFacturesLibres(clientId: string): Promise<FactureBreve[]> {
  if (!estIdentifiant(clientId)) return []
  const supabase = await createClient()
  const [factures, budgets] = await Promise.all([
    supabase.from('factures_vue').select('id,numero,date,total,paye,reste,avoir').eq('client_id', clientId).eq('statut', 'validee').order('date', { ascending: false }),
    supabase.from('budgets').select('facture_id,facture_fin_id').eq('client_id', clientId),
  ])
  if (factures.error) throw new Error(`Lecture des factures : ${factures.error.message}`)
  if (budgets.error) throw new Error(`Lecture des budgets : ${budgets.error.message}`)
  const prises = new Set((budgets.data as { facture_id: string | null; facture_fin_id: string | null }[]).flatMap((b) => [b.facture_id, b.facture_fin_id]))
  return (factures.data as FactureBreve[]).filter((f) => !prises.has(f.id))
}

// Ce qui attend ma réponse : les bons de commande créés par des clients, et leurs demandes de campagne. Le plus ancien en haut.
export type AValider = {
  budgets: (Budget & { client_nom: string; client_type: Client['type']; recu_le: string })[]
  demandes: (Demande & { client_nom: string; client_type: Client['type'] })[]
  // Les bons de commande ouverts : une demande de campagne se prépare dans l'un d'eux.
  ouverts: Budget[]
  // Les plans média envoyés par une agence partenaire, avec son nom, celui de son client et le bon de commande.
  plans: PlanEnvoye[]
}
export type PlanEnvoye = { id: string; budget_id: string; envoye_le: string; campagnes: CampagnePlan[]; client_id: string; client_nom: string; agence_nom: string; bc: string; budget: number }
export async function listerAValider(): Promise<AValider> {
  const supabase = await createClient()
  const [budgets, demandes, clients, ouverts, plans] = await Promise.all([
    supabase.from('budgets').select(BUDGET).eq('etat', 'attente').order('created_at'),
    supabase.from('demandes').select('id,client_id,genre,texte,etat,created_at,traitee_le').eq('etat', 'envoyee').order('created_at'),
    supabase.from('clients').select('id,nom,type'),
    supabase.from('budgets').select(BUDGET).eq('etat', 'ouvert').order('created_at', { ascending: false }),
    supabase.from('plans_agence').select('id,budget_id,envoye_le,campagnes').eq('etat', 'envoye').order('envoye_le'),
  ])
  if (ouverts.error) throw new Error(`Lecture des bons de commande ouverts : ${ouverts.error.message}`)
  if (budgets.error) throw new Error(`Lecture des bons de commande à valider : ${budgets.error.message}`)
  if (demandes.error) throw new Error(`Lecture des demandes : ${demandes.error.message}`)
  if (clients.error) throw new Error(`Lecture des clients : ${clients.error.message}`)
  const parClient = new Map((clients.data as Pick<Client, 'id' | 'nom' | 'type'>[]).map((c) => [c.id, c]))
  const de = (id: string) => ({ client_nom: parClient.get(id)?.nom ?? '', client_type: parClient.get(id)?.type ?? ('pro' as Client['type']) })
  const lesOuverts = (ouverts.data as unknown as LigneBudget[]).map(versBudget)
  // Les plans envoyés : tant que la base n'a pas leur table, la file s'affiche sans eux.
  const recus = (plans.error ? [] : (plans.data as { id: string; budget_id: string; envoye_le: string | null; campagnes: unknown }[])).flatMap((p) => {
    const b = lesOuverts.find((x) => x.id === p.budget_id)
    if (!b) return []
    const client = parClient.get(b.client_id) as (Pick<Client, 'id' | 'nom' | 'type'> & { agence_id?: string | null }) | undefined
    return [{ id: p.id, budget_id: p.budget_id, envoye_le: p.envoye_le ?? '', campagnes: typerPlan(p.campagnes), client_id: b.client_id, client_nom: client?.nom ?? '', agence_nom: '', bc: nomBudget(b), budget: b.budget }]
  })
  if (recus.length) {
    const { data: liens } = await supabase.from('clients').select('id,agence_id').in('id', recus.map((p) => p.client_id))
    for (const p of recus) p.agence_nom = parClient.get(((liens ?? []) as { id: string; agence_id: string | null }[]).find((x) => x.id === p.client_id)?.agence_id ?? '')?.nom ?? ''
  }
  return {
    budgets: (budgets.data as unknown as LigneBudget[]).map((b) => ({ ...versBudget(b), ...de(b.client_id), recu_le: b.created_at ?? '' })),
    demandes: (demandes.data as Demande[]).map((d) => ({ ...d, ...de(d.client_id) })),
    ouverts: lesOuverts,
    plans: recus,
  }
}

// Les demandes des agences qui attendent ma réponse, la plus ancienne en haut, avec le bon de commande, le client et l'agence.
export type DemandeRecue = DemandePlan & { budget_id: string; bc: string; client_id: string; client_nom: string; agence_nom: string; campagnes: { id: string; objectif: string; ordre: number }[] }
export async function listerDemandesPlan(): Promise<DemandeRecue[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('demandes_plan').select('id,budget_id,etat,changements,justificatif,message,motif,repondu_le,created_at').eq('etat', 'envoyee').order('created_at')
  if (error || !data?.length) return []
  const lignes = data as { budget_id: string; created_at: string }[]
  const ids = [...new Set(lignes.map((d) => d.budget_id))]
  const [budgets, campagnes, clients] = await Promise.all([
    supabase.from('budgets').select('id,client_id,genre,numero').in('id', ids),
    supabase.from('campagnes').select('id,budget_id,objectif,ordre').in('budget_id', ids),
    supabase.from('clients').select('id,nom,agence_id'),
  ])
  const parClient = new Map(((clients.data ?? []) as { id: string; nom: string; agence_id: string | null }[]).map((c) => [c.id, c]))
  return lignes.flatMap((d) => {
    const b = ((budgets.data ?? []) as { id: string; client_id: string; genre: Budget['genre']; numero: string | null }[]).find((x) => x.id === d.budget_id)
    if (!b) return []
    const client = parClient.get(b.client_id)
    return [{
      ...typerDemande({ ...d, le: d.created_at }),
      budget_id: d.budget_id,
      bc: b.numero ?? 'Bon de commande',
      client_id: b.client_id,
      client_nom: client?.nom ?? '',
      agence_nom: parClient.get(client?.agence_id ?? '')?.nom ?? '',
      campagnes: ((campagnes.data ?? []) as { id: string; budget_id: string; objectif: string; ordre: number }[]).filter((c) => c.budget_id === d.budget_id),
    }]
  })
}

// Tout l'historique d'un plan d'agence, mes lignes privées comprises, et les demandes de l'agence.
export async function lireHistoriquePlan(budgetId: string): Promise<{ lignes: LigneHistorique[]; demandes: DemandePlan[] }> {
  if (!estIdentifiant(budgetId)) return { lignes: [], demandes: [] }
  const supabase = await createClient()
  const [h, d] = await Promise.all([
    supabase.from('historique_plan').select('id,qui,quoi,avant,apres,note,prive,created_at').eq('budget_id', budgetId).order('created_at'),
    supabase.from('demandes_plan').select('id,etat,changements,justificatif,message,motif,repondu_le,created_at').eq('budget_id', budgetId).order('created_at'),
  ])
  return {
    lignes: ((h.data ?? []) as (Omit<LigneHistorique, 'le'> & { created_at: string })[]).map((x) => ({ ...x, le: x.created_at })),
    demandes: ((d.data ?? []) as { created_at: string }[]).map((x) => typerDemande({ ...x, le: x.created_at })),
  }
}

// Le plan qu'une agence fait sur un de mes bons de commande, s'il y en a un.
export async function lirePlanDuBudget(budgetId: string): Promise<{ id: string; etat: EtatPlan; envoye_le: string | null; repondu_le: string | null } | null> {
  if (!estIdentifiant(budgetId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('plans_agence').select('id,etat,envoye_le,repondu_le').eq('budget_id', budgetId).maybeSingle()
  if (error) return null
  return (data as { id: string; etat: EtatPlan; envoye_le: string | null; repondu_le: string | null } | null) ?? null
}

// Un plan média envoyé par une agence, avec son bon de commande, son client et l'agence. Rien s'il n'est pas à moi.
export type PlanRecu = {
  id: string
  budget_id: string
  niveau: NiveauPlan
  etat: EtatPlan
  // Tel qu'il est dans la base : il se contrôle avant d'être accepté.
  brut: unknown
  campagnes: CampagnePlan[]
  cree_le: string
  envoye_le: string | null
  motif: string
  detail: string
  repondu_le: string | null
}
export async function lirePlanRecu(id: string): Promise<{ plan: PlanRecu; budget: Budget; client: Client; agence: Client } | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('plans_agence').select('id,budget_id,niveau,etat,campagnes,cree_le,envoye_le,motif,detail,repondu_le').eq('id', id).maybeSingle()
  if (error || !data) return null
  const ligne = data as Omit<PlanRecu, 'brut' | 'campagnes'> & { campagnes: unknown }
  const budget = await lireBudget(ligne.budget_id)
  const client = budget ? await lireClient(budget.client_id) : null
  const agence = client?.agence_id ? await lireClient(client.agence_id) : null
  if (!budget || !client || !agence) return null
  return { plan: { ...ligne, brut: ligne.campagnes, campagnes: typerPlan(ligne.campagnes) }, budget, client, agence }
}

// Une demande de campagne, si elle est à moi.
export async function lireDemande(id: string): Promise<Demande | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data } = await supabase.from('demandes').select('id,client_id,genre,texte,etat,created_at,traitee_le').eq('id', id).maybeSingle()
  return (data as Demande | null) ?? null
}

// Un budget, s'il est à moi.
export async function lireBudget(id: string): Promise<Budget | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('budgets').select(BUDGET).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du budget : ${error.message}`)
  return data ? versBudget(data as unknown as LigneBudget) : null
}

// ---------- Plan média ----------

const COMPTE = 'id,nom,plateforme,devise,taux_dollar,client_id,ferme_le'

// Mes comptes pub, par nom. Les comptes fermés viennent aussi : c'est à l'écran de les écarter.
async function listerComptesPubLu(): Promise<ComptePub[]> {
  const supabase = await createClient()
  // Les comptes de Rubis et leurs comptes chez Meta, lus ensemble.
  const [{ data, error }, { data: meta }] = await Promise.all([
    supabase.from('comptes_pub').select(COMPTE).order('nom'),
    supabase.from('meta_comptes').select('id,nom,devise,compte_pub_id').not('compte_pub_id', 'is', null),
  ])
  if (error) throw new Error(`Lecture des comptes pub : ${error.message}`)
  // Un compte relié à Meta porte partout son vrai nom chez Meta, avec son numéro.
  const vrais = new Map((meta ?? []).map((m) => [m.compte_pub_id as string, { nom: `${m.nom} (act_${m.id})`, devise: String(m.devise ?? '') }]))
  return (data as ComptePub[])
    .map((c) => ({ ...c, nom: vrais.get(c.id)?.nom ?? c.nom, ...(vrais.get(c.id)?.devise ? { devise_meta: vrais.get(c.id)!.devise } : {}), taux_dollar: c.taux_dollar === null ? null : Number(c.taux_dollar) }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
}

export async function lireComptePub(id: string): Promise<ComptePub | null> {
  if (!estIdentifiant(id)) return null
  return (await listerComptesPub()).find((c) => c.id === id) ?? null
}

// Mes coûts de la période pour un trimestre (« 2026-T4 »).
export async function listerCouts(trimestre: string): Promise<CoutPeriode[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('couts_periode').select('id,compte_id,objectif,trimestre,cout').eq('trimestre', trimestre).order('objectif')
  if (error) throw new Error(`Lecture des coûts de la période : ${error.message}`)
  return (data as CoutPeriode[]).map((c) => ({ ...c, cout: Number(c.cout) }))
}

// Ce que mes campagnes ont vraiment coûté sur un trimestre, d'après les résultats importés pendant ce trimestre :
// le dépensé (en dollars) et le résultat, par compte et par objectif. La clé est « compte|objectif ».
export type CoutsReels = Record<string, { depense: number; resultat: number }>
export async function listerCoutsReels(trimestre: string): Promise<CoutsReels> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('campagnes').select('compte_id,objectif,adsets(ads(resultat,depense_usd,resultats_au))')
  if (error) throw new Error(`Lecture des coûts réels : ${error.message}`)
  const [debut, fin] = bornesTrimestre(trimestre)
  const totaux: CoutsReels = {}
  type Brute = { compte_id: string; objectif: string; adsets: { ads: { resultat: number; depense_usd: number; resultats_au: string | null }[] }[] }
  for (const c of data as unknown as Brute[])
    for (const a of c.adsets ?? [])
      for (const x of a.ads ?? []) {
        if (!x.resultats_au || x.resultats_au < debut || x.resultats_au > fin) continue
        const t = (totaux[`${c.compte_id}|${c.objectif}`] ??= { depense: 0, resultat: 0 })
        t.depense += Number(x.depense_usd)
        t.resultat += x.resultat
      }
  return totaux
}

const CAMPAGNE =
  '*,adsets(*,ads(id,adset_id,ordre,lien_type,lien_url,drive_url,meta_media,cta,format,texte,titre,meta_ad_id,creatif,resultat,depense,depense_usd,resultats_au))'
const versCampagne = (c: Campagne): Campagne => ({
  ...c,
  budget_usd: Number(c.budget_usd),
  cout: Number(c.cout),
  ...(c.prix_client !== undefined ? { prix_client: c.prix_client === null ? null : Number(c.prix_client) } : {}),
  adsets: [...(c.adsets ?? [])]
    .sort((a, b) => a.ordre - b.ordre)
    .map((a) => ({
      ...a,
      budget_usd: a.budget_usd === null ? null : Number(a.budget_usd),
      ads: [...(a.ads ?? [])].sort((x, y) => x.ordre - y.ordre).map((x) => ({ ...x, depense: Number(x.depense), depense_usd: Number(x.depense_usd) })),
    })),
})

// Les chiffres de Meta des campagnes qui y sont suivies (publiées depuis Rubis ou reliées à la main).
async function avecMeta(campagnes: Campagne[]): Promise<Campagne[]> {
  const ids = campagnes.filter((c) => c.meta_campagne_id).map((c) => c.id)
  if (ids.length === 0) return campagnes
  const supabase = await createClient()
  const { data, error } = await supabase.from('campagnes_chiffres_meta').select('campagne_id,resultat,depense_usd').in('campagne_id', ids)
  if (error) throw new Error(`Lecture des chiffres de Meta : ${error.message}`)
  const parId = new Map((data as { campagne_id: string; resultat: number; depense_usd: number }[]).map((l) => [l.campagne_id, { resultat: Number(l.resultat), depense_usd: Number(l.depense_usd) }]))
  return campagnes.map((c) => ({ ...c, meta: parId.get(c.id) ?? null }))
}

// Les campagnes d'un budget, dans leur ordre, avec leurs ad sets et leurs ads.
export async function listerCampagnes(budgetId: string): Promise<Campagne[]> {
  if (!estIdentifiant(budgetId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('campagnes').select(CAMPAGNE).eq('budget_id', budgetId).order('ordre')
  if (error) throw new Error(`Lecture des campagnes : ${error.message}`)
  return avecMeta((data as unknown as Campagne[]).map(versCampagne))
}

// Les campagnes de plusieurs budgets d'un coup, avec leurs ad sets et leurs ads, sans leurs chiffres Meta : pour le planning
// des projets (31/12/2026), qui n'a besoin que de leur état, de leur date et de ce qui leur manque.
export async function listerCampagnesDesBudgets(budgetIds: string[]): Promise<Campagne[]> {
  const ids = Array.from(new Set(budgetIds.filter(estIdentifiant)))
  if (!ids.length) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('campagnes').select(CAMPAGNE).in('budget_id', ids).order('ordre')
  if (error) throw new Error(`Lecture des campagnes : ${error.message}`)
  return (data as unknown as Campagne[]).map(versCampagne)
}

// Les campagnes qui tournent (ou ont tourné) sur un compte pub.
export async function listerCampagnesDuCompte(compteId: string): Promise<Campagne[]> {
  if (!estIdentifiant(compteId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('campagnes').select(CAMPAGNE).eq('compte_id', compteId)
  if (error) throw new Error(`Lecture des campagnes du compte : ${error.message}`)
  return avecMeta((data as unknown as Campagne[]).map(versCampagne))
}

export async function lireCampagne(id: string): Promise<Campagne | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('campagnes').select(CAMPAGNE).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture de la campagne : ${error.message}`)
  return data ? (await avecMeta([versCampagne(data as unknown as Campagne)]))[0] : null
}

// Toutes mes campagnes, tous budgets réunis, avec le budget et le client de chacune.
export type CampagneSuivie = Campagne & { budget: Budget; client_nom: string; client_type: Client['type'] }
export async function listerToutesCampagnes(): Promise<CampagneSuivie[]> {
  const supabase = await createClient()
  const [campagnes, budgets, clients] = await Promise.all([
    supabase.from('campagnes').select(CAMPAGNE).order('created_at', { ascending: false }),
    supabase.from('budgets').select(BUDGET),
    supabase.from('clients').select('id,nom,type'),
  ])
  if (campagnes.error) throw new Error(`Lecture des campagnes : ${campagnes.error.message}`)
  if (budgets.error) throw new Error(`Lecture des budgets : ${budgets.error.message}`)
  if (clients.error) throw new Error(`Lecture des clients : ${clients.error.message}`)
  const parBudget = new Map((budgets.data as unknown as LigneBudget[]).map((b) => [b.id, versBudget(b)]))
  const parClient = new Map((clients.data as Pick<Client, 'id' | 'nom' | 'type'>[]).map((c) => [c.id, c]))
  const toutes = await avecMeta((campagnes.data as unknown as Campagne[]).map(versCampagne))
  return toutes.flatMap((c) => {
    const budget = parBudget.get(c.budget_id)
    const client = budget ? parClient.get(budget.client_id) : undefined
    return budget && client ? [{ ...c, budget, client_nom: client.nom, client_type: client.type }] : []
  })
}

// Le nombre d'envois de mes clients qui attendent ma réponse (bons de commande et demandes de campagne).
async function compterAValiderLu(): Promise<number> {
  const supabase = await createClient()
  const [b, d, p, m] = await Promise.all([
    supabase.from('budgets').select('id', { count: 'exact', head: true }).eq('etat', 'attente'),
    supabase.from('demandes').select('id', { count: 'exact', head: true }).eq('etat', 'envoyee'),
    supabase.from('plans_agence').select('id', { count: 'exact', head: true }).eq('etat', 'envoye'),
    supabase.from('demandes_plan').select('id', { count: 'exact', head: true }).eq('etat', 'envoyee'),
  ])
  return (b.count ?? 0) + (d.count ?? 0) + (p.count ?? 0) + (m.count ?? 0)
}

// Toutes les demandes de campagne de mes clients, la plus récente en haut, avec le client et la campagne préparée.
export type DemandeSuivie = Demande & { client_nom: string; client_type: Client['type']; campagne?: { id: string; nom: string; budget_id: string } }
export async function listerDemandes(): Promise<DemandeSuivie[]> {
  const supabase = await createClient()
  const [demandes, clients, campagnes] = await Promise.all([
    supabase.from('demandes').select('*').order('created_at', { ascending: false }),
    supabase.from('clients').select('id,nom,type'),
    supabase.from('campagnes').select('id,nom,budget_id'),
  ])
  if (demandes.error) throw new Error(`Lecture des demandes : ${demandes.error.message}`)
  if (clients.error) throw new Error(`Lecture des clients : ${clients.error.message}`)
  const parClient = new Map((clients.data as Pick<Client, 'id' | 'nom' | 'type'>[]).map((c) => [c.id, c]))
  const parCampagne = new Map(((campagnes.data ?? []) as { id: string; nom: string; budget_id: string }[]).map((c) => [c.id, c]))
  return (demandes.data as Demande[]).map((d) => ({
    ...d,
    client_nom: parClient.get(d.client_id)?.nom ?? '',
    client_type: parClient.get(d.client_id)?.type ?? 'pro',
    campagne: d.campagne_id ? parCampagne.get(d.campagne_id) : undefined,
  }))
}

// Les clients d'une agence, avec ce que je suis pour chacun : ses accès, ses bons de commande, ses campagnes actives,
// son budget consommé et son budget disponible (sur ses bons de commande en cours, au prix de l'agence).
export type ClientAgence = {
  client: Client
  acces: 'recus' | 'afaire'
  budgets: { id: string; nom: string; etat: Budget['etat'] }[]
  actives: number
  consomme: number | null
  disponible: number | null
  retirable: boolean
}
export async function listerClientsAgence(agenceId: string): Promise<ClientAgence[]> {
  if (!estIdentifiant(agenceId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('clients').select(CLIENT).eq('agence_id', agenceId).order('nom')
  if (error) throw new Error(`Lecture des clients de l’agence : ${error.message}`)
  const clients = data as Client[]
  if (!clients.length) return []
  const ids = clients.map((c) => c.id)
  const [budgets, acces, campagnes] = await Promise.all([
    supabase.from('budgets').select(BUDGET).in('client_id', ids).order('created_at'),
    supabase.from('acces_plateformes').select('client_id,plateforme,recu_le').in('client_id', ids),
    listerToutesCampagnes(),
  ])
  if (budgets.error) throw new Error(`Lecture des bons de commande : ${budgets.error.message}`)
  if (acces.error) throw new Error(`Lecture des accès : ${acces.error.message}`)
  const tousBudgets = (budgets.data as unknown as LigneBudget[]).map(versBudget)
  const tousAcces = acces.data as { client_id: string; plateforme: string; recu_le: string | null }[]
  return clients.map((client) => {
    const siens = tousBudgets.filter((b) => b.client_id === client.id)
    const ouverts = siens.filter((b) => b.etat === 'ouvert')
    const sesCampagnes = campagnes.filter((c) => siens.some((b) => b.id === c.budget_id))
    const consomme = ouverts.reduce((s, b) => {
      const { dollars } = calculDe(b)
      const depense = sesCampagnes.filter((c) => c.budget_id === b.id).reduce((t, c) => t + depenseDe(c), 0)
      return s + consommeDe(b.budget, dollars, depense)
    }, 0)
    const demandees = client.plateformes
    const recus = demandees.length > 0 && demandees.every((p) => tousAcces.some((a) => a.client_id === client.id && a.plateforme === p && a.recu_le))
    return {
      client,
      acces: recus ? 'recus' : 'afaire',
      budgets: siens.map((b) => ({ id: b.id, nom: nomBudget(b), etat: b.etat })),
      actives: sesCampagnes.filter((c) => c.etat === 'encours').length,
      consomme: ouverts.length ? consomme : null,
      disponible: ouverts.length ? ouverts.reduce((s, b) => s + b.budget, 0) - consomme : null,
      // Un client qui a un bon de commande ou une campagne ne se retire pas : son historique reste.
      retirable: siens.length === 0,
    }
  })
}

// L'équipe d'une agence (maquette validée le 27/12/2026) : ses project managers, le project manager de chacun de ses clients
// (rien : le propriétaire de l'agence) et qui a fait chaque bon de commande dans son espace. Ces lectures rendent du vide tant
// que la base n'a pas l'équipe.
export type MembreAgence = { id: string; nom: string; email: string; invite_le: string; connecte_le: string | null }
// Rien (null) tant que la base n'a pas l'équipe : la fiche ne montre pas encore la section « Équipe ».
export async function listerEquipeAgence(agenceId: string): Promise<MembreAgence[] | null> {
  if (!estIdentifiant(agenceId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('espace_membres').select('id,nom,email,invite_le,connecte_le').eq('agence_id', agenceId).order('nom')
  return error ? null : ((data ?? []) as MembreAgence[])
}
// Les clients d'une agence, nom et identifiant seulement (clients à confier à un project manager).
export async function listerNomsClientsAgence(agenceId: string): Promise<{ id: string; nom: string }[]> {
  if (!estIdentifiant(agenceId)) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('clients').select('id,nom').eq('agence_id', agenceId).order('nom')
  if (error) throw new Error(`Lecture des clients de l’agence : ${error.message}`)
  return (data ?? []) as { id: string; nom: string }[]
}
export async function lireProjectManagers(agenceId: string): Promise<Map<string, string | null>> {
  if (!estIdentifiant(agenceId)) return new Map()
  const supabase = await createClient()
  const { data, error } = await supabase.from('clients').select('id,pm_id').eq('agence_id', agenceId)
  return error ? new Map() : new Map(((data ?? []) as { id: string; pm_id: string | null }[]).map((c) => [c.id, c.pm_id]))
}
export async function lireFaitPar(budgetIds: string[]): Promise<Map<string, string>> {
  const ids = budgetIds.filter(estIdentifiant)
  if (!ids.length) return new Map()
  const supabase = await createClient()
  const { data, error } = await supabase.from('budgets').select('id,fait_par').in('id', ids)
  return error ? new Map() : new Map(((data ?? []) as { id: string; fait_par: string }[]).filter((b) => b.fait_par).map((b) => [b.id, b.fait_par]))
}

// Mes clients, nom et identifiant seulement (choix d'un client dans une liste).
export async function listerClientsCourts(): Promise<{ id: string; nom: string }[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('clients').select('id,nom').order('nom')
  if (error) throw new Error(`Lecture des clients : ${error.message}`)
  return (data ?? []) as { id: string; nom: string }[]
}

// Lu une seule fois par affichage de page, même appelé à plusieurs endroits.
export const lireProfil = cache(lireProfilLu)

// Lu une seule fois par affichage de page, même appelé à plusieurs endroits.
export const listerComptesPub = cache(listerComptesPubLu)

// Lu une seule fois par affichage de page, même appelé à plusieurs endroits.
export const compterAValider = cache(compterAValiderLu)

// Les compteurs du menu Ads : demandes de campagne à traiter (Media planning), brouillons sur Meta à publier (Media buying).
async function compterAdsLu(): Promise<{ demandes: number; brouillons: number }> {
  const supabase = await createClient()
  const [d, b] = await Promise.all([
    supabase.from('demandes').select('id', { count: 'exact', head: true }).eq('etat', 'envoyee'),
    supabase.from('campagnes').select('id', { count: 'exact', head: true }).not('meta_campagne_id', 'is', null).is('meta_publiee_le', null).neq('etat', 'terminee'),
  ])
  return { demandes: d.count ?? 0, brouillons: b.count ?? 0 }
}
export const compterAds = cache(compterAdsLu)
