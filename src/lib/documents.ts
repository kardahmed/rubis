// Prépare les textes d'un devis ou d'une facture pour le PDF.
import { ajouterAns, dateFr, ecrireQuantite, ecrireRemise, enDinars, tauxTimbre, totaux, type Taux } from './calculs'
import { estSociete } from './espace'
import { da, taux } from './format'
import type { DonneesPdf } from './pdf'
import type { Avoir, Client, Devis, Facture, Profil } from './types'

const emetteur = (p: Profil, logo?: string): DonneesPdf['emetteur'] => {
  const activite = p.activite ? `Auto-entrepreneur, ${p.activite[0].toLowerCase()}${p.activite.slice(1)}` : 'Auto-entrepreneur'
  // Identifiants fiscaux, en tête de chaque devis et facture.
  const fiscal = [
    [p.nif && `NIF ${p.nif}`, p.nin && `NIN ${p.nin}`].filter(Boolean).join('   '),
    [p.carte_numero && `Carte auto-entrepreneur n° ${p.carte_numero}`, p.article_imposition && `Art. d’imposition ${p.article_imposition}`].filter(Boolean).join('   '),
  ].filter(Boolean)
  const pied = `${p.nom || 'Auto-entrepreneur'}${p.nom ? ', auto-entrepreneur' : ''}.`
  return { nom: p.nom || 'Auto-entrepreneur', activite, adresse: p.adresse, fiscal, pied, telephone: p.telephone, logo }
}

// Coordonnées du client ; pour une entreprise, ses identifiants : NIF, NIS, registre du commerce, article d'imposition.
const lignesClient = (c: Client | null) => {
  if (!c) return []
  const identifiants =
    estSociete(c)
      ? [c.nif && `NIF ${c.nif}`, c.nis && `NIS ${c.nis}`, c.rc && `RC ${c.rc}`, c.article_imposition && `Art. d’imposition ${c.article_imposition}`]
      : []
  return [c.contact, c.adresse, ...identifiants].filter((l): l is string => Boolean(l))
}

const moins = (n: number) => `- ${da(n)}`

export function pdfDevis(devis: Devis, client: Client | null, profil: Profil, logo?: string): DonneesPdf {
  const t = totaux(devis.lignes)
  const acompte = Math.round((t.total * devis.acompte_pct) / 100)
  const conditions = [
    devis.acompte_pct > 0 && devis.acompte_pct < 100
      ? `Acompte de ${devis.acompte_pct} % à la commande : ${da(acompte)}.`
      : devis.acompte_pct >= 100
        ? `Paiement à la commande : ${da(t.total)}.`
        : `Paiement à la livraison : ${da(t.total)}.`,
    devis.acompte_pct > 0 && devis.acompte_pct < 100 ? `Solde à la livraison : ${da(t.total - acompte)}.` : '',
    'Paiement par virement, par chèque ou en espèces. Un paiement en espèces ajoute le droit de timbre.',
  ].filter(Boolean) as string[]
  const totalAnnuel = devis.annuels.reduce((a, x) => a + x.prix_an, 0)
  const meta: [string, string][] = [['Date', dateFr(devis.date)]]
  if (devis.valable_jusqu) meta.push(['Valable jusqu’au', dateFr(devis.valable_jusqu)])

  return {
    genre: 'Devis',
    numero: devis.numero,
    emetteur: emetteur(profil, logo),
    client: { nom: client?.nom ?? devis.client_nom, lignes: lignesClient(client) },
    meta,
    lignes: devis.lignes.map((l) => ({
      designation: l.designation,
      description: l.description,
      quantite: ecrireQuantite(l.quantite, l.unite),
      prix: da(l.prix_unitaire),
      remise: ecrireRemise(l.remise_type, l.remise_valeur) + (l.remise_type === 'da' ? ' DA' : ''),
      total: da(l.net),
    })),
    avecRemise: t.remise > 0,
    conditions,
    totaux: t.remise > 0 ? [{ label: 'Sous-total', valeur: da(t.brut) }, { label: 'Remises', valeur: moins(t.remise) }] : [],
    total: { label: 'Total du devis', valeur: da(t.total) },
    mention: devis.mention_tva || profil.mention_tva,
    encadre: devis.annuels.length
      ? {
          titre: 'Paiements annuels',
          intro: 'Après la mise en ligne, ces éléments se renouvellent chaque année.',
          rangs: [
            ...devis.annuels.map((a) => ({ label: a.nom, valeur: da(a.prix_an) })),
            { label: 'Total par an', valeur: da(totalAnnuel), fort: true },
          ],
          note: `Première échéance : ${dateFr(devis.premiere_echeance ?? ajouterAns(devis.date, 1))}`,
        }
      : undefined,
    signatures: [
      ['Le prestataire', profil.nom],
      ['Bon pour accord', 'Date, signature et cachet du client'],
    ],
  }
}

const MODES = { virement: 'par virement', cheque: 'par chèque', especes: 'en espèces' } as const

export function pdfFacture(facture: Facture, client: Client | null, profil: Profil, logo?: string): DonneesPdf {
  const t = totaux(facture.lignes)
  const bareme: Taux = [Number(profil.timbre_1), Number(profil.timbre_2), Number(profil.timbre_3)]
  const aPayer = t.total + facture.timbre
  const meta: [string, string][] = [
    ['Date', dateFr(facture.date)],
    ['Échéance', dateFr(facture.echeance)],
  ]
  if (facture.devis_numero) meta.push(['Devis', facture.devis_numero])
  // Le mode de paiement de la facture ; à défaut, celui de la fiche du client.
  const mode = facture.mode_paiement ?? client?.mode_paiement ?? null
  if (mode) meta.push(['Paiement', { cheque: 'Par chèque', virement: 'Par virement', especes: 'En espèces' }[mode]])

  const rangs = facture.paiements.flatMap((p) => {
    const recu = { label: `${p.libelle || 'Paiement'} reçu le ${dateFr(p.date)}, ${MODES[p.mode]}`, valeur: da(p.montant) }
    return p.timbre > 0
      ? [recu, { label: `Droit de timbre réglé avec ce paiement (${taux(tauxTimbre(p.montant, bareme))} %)`, valeur: da(p.timbre) }]
      : [recu]
  })
  const virement = [profil.banque, profil.rib && `RIB ${profil.rib}`].filter(Boolean).join(', ')
  const cheque = profil.ordre_cheque || profil.nom
  const parVirement = virement && `Par virement : ${virement}.`
  const parCheque = cheque && `Par chèque, à l’ordre de ${cheque}.`
  const enEspeces = 'En espèces : le droit de timbre s’ajoute au montant payé.'
  // Un mode de paiement attendu : seul celui-ci est indiqué.
  const solde = (
    mode === 'cheque' ? [parCheque] : mode === 'virement' ? [parVirement] : mode === 'especes' ? [enEspeces] : [[parVirement, parCheque].filter(Boolean).join(' '), enEspeces]
  ).filter((l): l is string => Boolean(l))

  return {
    genre: 'Facture',
    numero: facture.numero ?? '',
    emetteur: emetteur(profil, logo),
    client: { nom: client?.nom ?? facture.client_nom, lignes: lignesClient(client) },
    meta,
    lignes: facture.lignes.map((l) => ({
      designation: l.designation,
      description: l.description,
      quantite: ecrireQuantite(l.quantite, l.unite),
      prix: da(l.prix_unitaire),
      remise: ecrireRemise(l.remise_type, l.remise_valeur) + (l.remise_type === 'da' ? ' DA' : ''),
      total: da(l.net),
    })),
    avecRemise: t.remise > 0,
    totaux: [
      ...(t.remise > 0 ? [{ label: 'Sous-total', valeur: da(t.brut) }, { label: 'Remises', valeur: moins(t.remise) }] : []),
      ...(facture.timbre > 0
        ? [{ label: 'Total', valeur: da(t.total) }, { label: 'Droit de timbre (paiement en espèces)', valeur: da(facture.timbre) }]
        : []),
    ],
    total: { label: facture.timbre > 0 ? 'Total à payer' : 'Total', valeur: da(aPayer) },
    mention: facture.mention_tva || profil.mention_tva,
    enLettres: enDinars(aPayer),
    encadre:
      facture.paiements.length || facture.avoirs.length
        ? {
            titre: facture.paiements.length ? 'Règlements' : 'Avoirs',
            rangs: [
              ...rangs,
              ...facture.avoirs.map((a) => ({ label: `Avoir ${a.numero} du ${dateFr(a.date)}`, valeur: moins(a.montant) })),
              facture.reste > 0
                ? { label: `Reste à payer avant le ${dateFr(facture.echeance)}`, valeur: da(facture.reste), fort: true }
                : {
                    label: facture.avoir >= t.total ? 'Facture annulée par avoir' : 'Facture réglée en totalité',
                    valeur: da(0),
                    fort: true,
                  },
            ],
          }
        : undefined,
    paiement: facture.reste > 0 ? solde : undefined,
    signatures: [
      ['Le prestataire', profil.nom],
      ['Reçu par le client', 'Date et signature'],
    ],
  }
}

// L'avoir en PDF : une ligne qui renvoie à la facture d'origine, et son montant.
export function pdfAvoir(avoir: Avoir, facture: Facture, client: Client | null, profil: Profil, logo?: string): DonneesPdf {
  const total = facture.lignes.reduce((a, l) => a + l.net, 0)
  const toute = avoir.montant >= total
  return {
    genre: 'Avoir',
    numero: avoir.numero,
    emetteur: emetteur(profil, logo),
    client: { nom: client?.nom ?? facture.client_nom, lignes: lignesClient(client) },
    meta: [
      ['Date', dateFr(avoir.date)],
      ['Facture', facture.numero ?? ''],
      ['Du', dateFr(facture.date)],
    ],
    lignes: [
      {
        designation: toute ? `Annulation de la facture ${facture.numero}` : `Avoir partiel sur la facture ${facture.numero}`,
        description: avoir.motif,
        quantite: '1',
        prix: da(avoir.montant),
        remise: '',
        total: da(avoir.montant),
      },
    ],
    avecRemise: false,
    totaux: [{ label: `Montant de la facture ${facture.numero}`, valeur: da(total) }],
    total: { label: 'Montant de l’avoir', valeur: da(avoir.montant) },
    mention: facture.mention_tva || profil.mention_tva,
    enLettres: enDinars(avoir.montant),
    signatures: [
      ['Le prestataire', profil.nom],
      ['Reçu par le client', 'Date et signature'],
    ],
  }
}
