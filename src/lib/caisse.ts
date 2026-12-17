// Point de caisse et repères du tableau de bord (lot 6, maquettes validées le 09/12/2026).
import { groupeCategorie } from './categories'
import { budgetsPourLots, lireTresorerie, sortiesEntre, tauxDuProfil } from './donnees-tresorerie'
import { lireProfil, listerFactures, listerPaiements } from './donnees'
import { calculerLots } from './lots'
import { enDa } from './projets'
import { effetsDe, travailAu } from './tresorerie'

const dernierJour = (mois: string) => {
  const d = new Date(`${mois}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return d.toISOString().slice(0, 10)
}
const veille = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

export const GROUPES = [
  ['client', 'Projets clients', 'Pub, production, déplacements, hébergement…'],
  ['agence', 'Agence', 'Local, studio, logiciels, frais de banque…'],
  ['toi', 'Toi', 'Pris pour moi, famille, proches, vie courante'],
  ['sadaka', 'Sadaka', 'Rémunération de la banque, sur le brut'],
  ['aucun', 'Non classé', 'Sorties sans catégorie'],
] as const

// Le capital de l'agence à une date : l'argent du travail de tous les comptes, en DA (les devises au taux de « Mes informations »).
export async function lireCaisse(mois: string) {
  const du = `${mois}-01`
  const au = dernierJour(mois)
  const annee = mois.slice(0, 4)
  const [t, profil, sorties, sortiesAnnee, budgets, factures, paiementsAnnee] = await Promise.all([
    lireTresorerie(),
    lireProfil(),
    sortiesEntre(du, au),
    sortiesEntre(`${annee}-01-01`, `${annee}-12-31`),
    budgetsPourLots(),
    listerFactures(),
    listerPaiements(`${annee}-01-01`, au),
  ])
  // Le chiffre d'affaires encaissé depuis janvier, jusqu'à la fin du mois (pour l'IFU).
  const encaisseAnnee = paiementsAnnee.reduce((s, p) => s + p.montant, 0)
  const taux = tauxDuProfil(profil)
  const comptes = t.comptes.map((c) => {
    const effets = effetsDe(c, t.mouvements, t.paiements)
    const debut = du <= c.depart_le ? c.depart : travailAu(c, effets, veille(du))
    const fin = travailAu(c, effets, au)
    return { compte: c, debut, fin, debutDa: enDa(debut, c.devise, taux), finDa: enDa(fin, c.devise, taux) }
  })
  const capitalDebut = comptes.reduce((s, c) => s + (c.debutDa ?? 0), 0)
  const capitalFin = comptes.reduce((s, c) => s + (c.finDa ?? 0), 0)
  const sansTaux = comptes.some((c) => c.finDa === null)

  const entrees = t.paiements.filter((p) => p.date >= du && p.date <= au)
  const entre = entrees.reduce((s, p) => s + p.montant + p.timbre, 0)
  const parGroupe = new Map<string, number>()
  for (const l of sorties) {
    const g = groupeCategorie(l.categorie) ?? 'aucun'
    parGroupe.set(g, (parGroupe.get(g) ?? 0) + l.montant_da)
  }
  const sorti = [...parGroupe.values()].reduce((s, v) => s + v, 0)
  const sadakaAnnee = sortiesAnnee.filter((l) => l.categorie === 'sadaka').reduce((s, l) => s + l.montant_da, 0)
  const impotsAnnee = sortiesAnnee.filter((l) => l.categorie === 'impots').reduce((s, l) => s + l.montant_da, 0)

  // Ce que tu as avancé en dollars pour un budget Ads et que sa facture ne t'a pas encore rendu.
  const compteUsd = t.comptes.find((c) => c.devise === 'USD')
  const paye = new Map(factures.map((f) => [f.id, { paye: f.total - f.reste, numero: f.numero, client: f.client_nom }]))
  const avances = compteUsd
    ? calculerLots(compteUsd, t.mouvements, budgets)
        .budgets.filter((b) => b.coutTotal !== null && b.facture_id)
        .map((b) => {
          const f = paye.get(b.facture_id!)
          const rendu = Math.min(b.paye ?? f?.paye ?? 0, b.facture)
          return { nom: b.nom, facture: f?.numero ?? '', reste: Math.max(0, Math.round(b.coutTotal! * (1 - rendu / b.facture))) }
        })
        .filter((a) => a.reste > 0)
    : []

  return { du, au, comptes, capitalDebut, capitalFin, sansTaux, entre, nbEntrees: entrees.length, parGroupe, sorti, sadakaAnnee, impotsAnnee, avances, profil, encaisseAnnee }
}
