import type { PlanDevis } from './plan'

export type Client = {
  id: string
  // Particulier, entreprise ('pro') ou agence partenaire.
  type: 'pro' | 'particulier' | 'agence'
  nom: string
  nif: string
  // Identifiants d'une entreprise : NIS, registre du commerce, article d'imposition.
  nis: string
  rc: string
  article_imposition: string
  contact: string
  adresse: string
  telephone: string
  email: string
  // Son dossier dans mon Drive, l'email avec lequel il est partagé, et le dernier problème de partage.
  drive_dossier_id?: string | null
  drive_partage?: string
  drive_erreur?: string
  // Groupe de sociétés auquel appartient ce client (vide s'il est seul).
  groupe_id: string | null
  // Mode de paiement attendu : seul celui-ci figure sur ses factures (vide : tous les modes).
  mode_paiement: ModePaiement | null
  // Accès à la plateforme (17/12/2026) : un client sans accès n'a pas d'espace ; il reçoit ses rapports. Absent : avec accès.
  acces?: boolean
  // Budget Ads : payé d'avance, bon de commande, ou compte du client (il paie la plateforme lui-même).
  budget_ads: 'avance' | 'bc' | 'compte_client'
  // Gestion d'un client qui paie sur son propre compte : montant fixe, ou pourcentage de ce qu'il dépense.
  gestion: 'fixe' | 'pourcentage' | null
  gestion_pct: number | null
  // Ce qu'une agence partenaire crée elle-même dans son plan média.
  plan_agence: 'rien' | 'campagnes' | 'tout' | null
  // Ad sets et ads dans l'espace du client : cachés, visibles, ou visibles avec leurs résultats.
  voit_adsets: 'caches' | 'visibles' | 'resultats'
  // Les indicateurs que je ne lui montre pas dans le tableau de ses campagnes (vide : il les voit tous).
  indicateurs_caches?: string[]
  // Le retour visé : le chiffre d'affaires qu'il lui faut pour 1 DA de pub. Vide : Nigrou ne dit jamais « rentable ».
  retour_vise?: number | null
  // Plateformes demandées : le client ne voit que celles-ci dans le partage des accès.
  plateformes: string[]
  // Tracking testé par moi, une fois les accès reçus.
  tracking_ok_le: string | null
  // Transféré dans la LLC (31/12/2026) : sa fiche de la LLC. La fiche d'ici reste, cachée de la liste, pour son historique.
  en_llc?: string | null
  // Client d'une agence partenaire : rangé sous elle, il ne voit pas Rubis. Ajouté par l'agence, dans son espace, ou par moi.
  agence_id: string | null
  ajoute_par_agence: boolean
  created_at: string
}

// L'espace d'un client : son invitation et sa première connexion.
export type Espace = { client_id: string; email: string; invite_le: string; connecte_le: string | null; jeton_jusqua: string | null }

export type Groupe = { id: string; nom: string }

export type Element = { id?: string; nom: string; prix_an: number; cout_an: number }

export type Service = {
  id: string
  // Code activité + numéro, par ex. 020306-01 (10/12/2026).
  code: string
  nom: string
  description: string
  prix: number
  facturation: 'forfait' | 'mois'
  service_elements: Element[]
}

export type Activite = { nom: string; code: string }

// Le dernier prix fait à un client pour un service du catalogue (27/12/2026) : il vient de son dernier devis envoyé,
// en négociation ou accepté (ou de celui d'une société de son groupe) où le service figure, avec sa description.
export type DernierPrix = { prix: number; description: string; numero: string; date: string }
// Par client, puis par service.
export type DerniersPrix = Record<string, Record<string, DernierPrix>>

export type Profil = {
  nom: string
  activite: string
  adresse: string
  telephone: string
  email: string
  nif: string
  nin: string
  article_imposition: string
  carte_numero: string
  carte_valide: string | null
  activites: Activite[]
  banque: string
  rib: string
  ordre_cheque: string
  timbre_1: number
  timbre_2: number
  timbre_3: number
  prefixe_devis: string
  prochain_devis: number
  prefixe_facture: string
  prochain_facture: number
  prefixe_avoir: string
  prochain_avoir: number
  prefixe_bc: string
  prochain_bc: number
  // Mes limites par plateforme : [ad sets par campagne, ads par ad set] ; null = pas de limite.
  limites_ads: Record<string, [number | null, number | null]>
  // Mes identifiants de partenaire et les étapes de partage des accès, par plateforme.
  partenaires: Record<string, { id: string; etapes: string }>
  mention_tva: string
  validite_jours: number
  acompte_pct: number
  delai_jours: number
  alerte_jours: number
  // Rythme des budgets : l'alerte part ce nombre de jours avant la fin prévue d'un budget Ads.
  alerte_budget_jours: number
  // Chemin du logo dans le casier de fichiers.
  logo: string
  // Repères fiscaux (lot 6)
  ifu_taux: number
  ifu_minimum: number
  casnos: number
  plafond: number
  // Dollar et refacturation
  taux_dollar: number | null
  // Taux de l'euro, pour compter les euros de la LLC dans les projets (partie 3, lot 4).
  taux_euro: number | null
  // Ce que lui coûte un dollar : Mes frais compte ses abonnements en dollars à ce coût (vide : au taux du dollar).
  cout_dollar: number | null
  frais_transaction: number
  marge_refacturation: number
}

// ---------- Budgets Ads ----------

// Budget Ads d'un client : un bon de commande, ou un budget payé d'avance sur sa facture d'avance payée.
// Ses leviers sont figés à la création : commission (ajoutée au budget), part dépensée en pub, taux du dollar, frais de transaction.
export type Budget = {
  id: string
  client_id: string
  genre: 'bc' | 'avance'
  // Numéro du bon de commande (vide pour un budget payé d'avance).
  numero: string | null
  facture_id: string | null
  // Numéro de la facture d'avance (budget payé d'avance).
  facture_numero: string | null
  date: string
  budget: number
  commission_pct: number
  part_pct: number
  taux: number
  transaction_pct: number
  etat: 'attente' | 'ouvert' | 'refuse' | 'termine'
  termine_le: string | null
  // Bon de commande terminé : la facture qui le règle.
  facture_fin_id: string | null
  // Bon de commande créé par le client dans son espace : il attend mon accord. Mon refus porte un motif.
  cree_par_client: boolean
  refus_motif: string
  repondu_le: string | null
}

// Demande d'un client depuis son espace : aujourd'hui, une demande de campagne.
// Trois statuts : envoyée (à traiter), campagne préparée (liée à sa campagne), classée sans campagne.
export type Demande = { id: string; client_id: string; genre: 'campagne'; texte: string; etat: 'envoyee' | 'preparee' | 'classee' | 'traitee'; created_at: string; traitee_le: string | null; campagne_id?: string | null }

// Augmentation d'un bon de commande : son budget ne baisse jamais.
export type Augmentation = { id: string; date: string; ancien: number; nouveau: number }

// Combinaison enregistrée : une commission et une part dépensée en pub.
export type Combinaison = { id: string; commission_pct: number; part_pct: number }

// ---------- Plan média ----------

// Compte pub : sa plateforme, sa devise et, hors dollar, combien d'unités de sa devise pour 1 dollar.
export type ComptePub = {
  id: string
  nom: string
  plateforme: string
  devise: string
  taux_dollar: number | null
  // Compte d'un client qui paie la pub lui-même (vide : le compte est à moi).
  client_id: string | null
  ferme_le: string | null
  // Relié à Meta : la vraie devise du compte chez Meta.
  devise_meta?: string
}

// Coût de la période, en dollars : par compte, par objectif et par trimestre (« 2026-T4 »).
export type CoutPeriode = { id: string; compte_id: string; objectif: string; trimestre: string; cout: number }

// Un créatif choisi dans la bibliothèque de Meta.
export type MediaMeta = { genre: 'image' | 'video' | 'publication' | 'instagram'; id: string; apercu: string; nom: string }

export type Ad = {
  id: string
  adset_id: string
  ordre: number
  lien_type: 'site' | 'whatsapp' | 'appel' | 'autre' | 'aucun'
  // Le lien de destination ; pour une pub d'appel, le numéro à appeler.
  lien_url: string
  drive_url: string
  // Le texte de la pub et son titre, envoyés à Meta avec le créatif.
  texte: string
  titre: string
  // La pub créée sur Meta pour cet ad.
  meta_ad_id?: string | null
  creatif: 'afournir' | 'recu' | 'valide'
  // Le créatif pris dans Meta au lieu de Drive (média du compte, publication de la page ou d'Instagram).
  meta_media?: MediaMeta | null
  // Bouton d'action choisi (vide : selon la destination) et format (« carrousel » : toutes les images du dossier).
  cta?: string
  format?: string
  // Résultats de l'import : cumul à la date du fichier. Le dépensé est dans la devise du compte, puis en dollars.
  resultat: number
  depense: number
  depense_usd: number
  resultats_au: string | null
}

export type AdSet = {
  id: string
  campagne_id: string
  ordre: number
  ciblage: string
  // Meta : audience et placements (vides pour les autres plateformes et les ad sets d'avant).
  audience?: unknown
  placements?: unknown
  // En ABO seulement.
  budget_usd: number | null
  objectif_calcule: number | null
  // L'ad set créé sur Meta pour celui-ci.
  meta_adset_id?: string | null
  ads: Ad[]
}

export type Campagne = {
  id: string
  budget_id: string
  ordre: number
  nom: string
  plateforme: string
  objectif: string
  // Lieu de conversion (Site Web, WhatsApp…). Vide pour les campagnes d'avant.
  lieu?: string
  zone: string
  compte_id: string
  mode: 'cbo' | 'abo'
  budget_usd: number
  cout: number
  cpm: boolean
  objectif_calcule: number
  debut: string | null
  fin: string | null
  etat: 'alancer' | 'encours' | 'pause' | 'terminee'
  lancee_le: string | null
  arretee_le: string | null
  // Campagne arrêtée que celle-ci remplace (« Arrêter et relancer »).
  relance_de: string | null
  // Entrée après coup, déjà terminée (TikTok, Snapchat, Google… que Rubis ne lit pas) : elle peut se retirer du plan.
  passee?: boolean
  // Son nom sur la plateforme, tel qu'il est écrit là-bas.
  nom_plateforme?: string
  // Son objectif est celui du plan média, posé à la main (0 : sans objectif) : il ne se recalcule plus sur ce qu'elle a dépensé.
  objectif_du_plan?: boolean
  // Son prix client (maquettes validées le 29/12/2026) : ce que le client paie un résultat dans mon plan média, en dinars
  // (pour 1 000 impressions au CPM). Son client voit ce prix comme coût par résultat. Rien : il voit son coût réel.
  prix_client?: number | null
  // Sa campagne sur Meta, quand elle est reliée : ses chiffres viennent alors de Meta.
  meta_campagne_id?: string | null
  // Le jour où Rubis l'a publiée sur Meta : son client la voit à partir de là.
  meta_publiee_le?: string | null
  // Ses chiffres sur Meta (dépense en dollars au taux de chaque jour), une fois publiée ou reliée à la main.
  meta?: { resultat: number; depense_usd: number } | null
  // Sa campagne sur TikTok, quand elle est reliée ; envoyée par Rubis (en brouillon), puis publiée.
  tiktok_campagne_id?: string | null
  tiktok_envoyee_le?: string | null
  tiktok_publiee_le?: string | null
  adsets: AdSet[]
}

// Résultat d'un enregistrement : un message d'erreur ou une confirmation,
// avec les valeurs saisies pour que le formulaire les garde affichées.
// `champ` : la case en cause, que l'écran met en rouge avec l'erreur juste dessous.
export type Etat = { erreur?: string; ok?: string; valeurs?: Record<string, string>; champ?: string }

// ---------- Devis ----------

// « En négociation » : du premier « Le client négocie » jusqu'à l'accord ou au refus, même sur plusieurs versions.
export type StatutDevis = 'brouillon' | 'envoye' | 'negociation' | 'accepte' | 'refuse'

// Ligne de devis ou de facture, telle qu'enregistrée (montants calculés par l'application).
export type Ligne = {
  service_id: string | null
  designation: string
  description: string
  quantite: number
  unite: string
  prix_unitaire: number
  remise_type: 'pct' | 'da' | null
  remise_valeur: number
  brut: number
  remise: number
  net: number
}

export type Annuel = { nom: string; prix_an: number; cout_an: number }

export type DevisResume = {
  id: string
  numero: string
  client_id: string
  client_nom: string
  date: string
  valable_jusqu: string | null
  statut: StatutDevis
  acompte_pct: number
  premiere_echeance: string | null
  mention_tva: string
  envoye_le: string | null
  repondu_le: string | null
  created_at: string
  total: number
  total_annuel: number
  // Première facture du devis (la seule quand il n'est pas facturé en tranches).
  facture_id?: string | null
  facture_numero?: string | null
  // Désignation de la première ligne.
  objet?: string | null
  // Factures du devis : combien, combien de validées, et pour quel montant validé.
  nb_factures?: number
  nb_validees?: number
  montant_valide?: number
  // Brouillons compris : ce qui est déjà réparti en factures.
  montant_facture?: number
  // Remise sur le total, après celles des lignes (demandée le 06/12/2026) : réglage, sous-total et montant.
  // `total` est le total après cette remise.
  remise_type?: 'pct' | 'da' | null
  remise_valeur?: number
  sous_total?: number
  remise_globale?: number
}

export type Devis = DevisResume & { lignes: Ligne[]; annuels: Annuel[]; plan?: PlanDevis | null }

// ---------- Factures et paiements ----------

export type ModePaiement = 'virement' | 'cheque' | 'especes'

export type Paiement = {
  id: string
  facture_id: string
  date: string
  libelle: string
  mode: ModePaiement
  montant: number
  // Droit de timbre : plus jamais ajouté depuis le 25/12/2026 (Ahmad), toujours 0.
  timbre: number
  cheque_numero: string
  cheque_banque: string
  cheque_date: string | null
  // Chemin de l'image jointe (chèque, reçu signé, avis de virement).
  justificatif: string
  // Suivi d'un chèque : reçu, déposé à la banque, puis encaissé ou rejeté (vide pour les autres modes).
  cheque_statut: StatutCheque | null
  depot_date: string | null
  depot_banque: string
  depot_justificatif: string
  encaisse_date: string | null
  rejet_date: string | null
  rejet_motif: string
  rejet_justificatif: string
}

export type StatutCheque = 'recu' | 'depose' | 'encaisse' | 'rejete'

// Brouillon : pas de numéro, tout se modifie. Validée : numéro pris, plus rien ne change.
export type StatutFacture = 'brouillon' | 'validee'

export type FactureResume = {
  id: string
  // Vide tant que la facture est en brouillon.
  numero: string | null
  statut: StatutFacture
  // Tranche d'un devis facturé en plusieurs fois : rang et nombre de tranches.
  tranche: number | null
  tranches: number | null
  client_id: string
  client_nom: string
  devis_id: string | null
  devis_numero: string | null
  abonnement_id: string | null
  date: string
  echeance: string
  objet: string
  mention_tva: string
  created_at: string
  total: number
  paye: number
  timbre: number
  reste: number
  // Mode de paiement de la facture (à défaut, celui de la fiche du client).
  mode_paiement: ModePaiement | null
  // Projet de la facture : ses paiements y vont. Vide : l'agence.
  projet_id: string | null
  // Total des avoirs faits sur la facture.
  avoir: number
  // Remise sur le total, après celles des lignes (demandée le 06/12/2026) : réglage, sous-total et montant.
  // `total` est le total après cette remise. Jamais sur une facture issue d'un devis.
  remise_type?: 'pct' | 'da' | null
  remise_valeur?: number
  sous_total?: number
  remise_globale?: number
}

// Avoir : annule tout ou partie d'une facture validée. Il a son propre numéro et ne se modifie plus.
export type Avoir = { id: string; facture_id: string; numero: string; date: string; montant: number; motif: string }

export type Facture = FactureResume & { lignes: Ligne[]; paiements: Paiement[]; avoirs: Avoir[] }

export type PaiementJournal = Paiement & { facture_numero: string; client_id: string; client_nom: string }

// ---------- Abonnements clients ----------

export type Abonnement = {
  id: string
  client_id: string
  client_nom: string
  devis_id: string | null
  echeance: string
  elements: ElementAbonnement[]
  // Totaux par an en DA (les éléments en dollars sans taux n'y sont pas).
  prix: number
  cout: number
  // Un élément en dollars attend le taux du dollar.
  sans_taux: boolean
}

export type Devise = 'DZD' | 'USD'

// Élément refacturé : achat (lu dans Mes frais ou saisi), frais de transaction, prix client, en sa devise et en DA.
export type ElementAbonnement = {
  nom: string
  frais_id: string | null
  devise: Devise
  prix_an: number | null
  cout_an: number
  achat: number
  transaction: number
  prix: number
  marge: number
  prix_da: number | null
  cout_da: number | null
}

// ---------- Mes frais ----------

// Dépense réelle, lue sur un relevé bancaire.
export type Depense = { id: string; date: string; libelle: string; marchand: string; montant: number; categorie: string }

export type Frais = {
  id: string
  nom: string
  rythme: 'mensuel' | 'annuel'
  montant: number
  prochain_paiement: string | null
  devise: Devise
  client_id: string | null
  renouvellement_auto: boolean | null
}
