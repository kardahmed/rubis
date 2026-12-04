// Vérifications faites avant de valider une facture. Tout se calcule à partir du brouillon et des données existantes.
// « bloque » : la facture ne serait pas valable, la validation est impossible.
// « attention » : la validation reste possible, après confirmation.
import { dateFr } from './calculs'
import { estSociete } from './espace'
import { da } from './format'
import type { Client, Profil } from './types'

export type GenreControle = 'bloque' | 'attention' | 'ok'
export type Controle = { genre: GenreControle; titre: string; texte: string; lien?: { label: string; href: string } }

export type InfosProfil = Pick<Profil, 'nom' | 'nif' | 'nin' | 'carte_numero' | 'adresse' | 'rib'>

// Repères tirés des factures validées : total facturé par année et dernière facture.
export type Reperes = {
  profil: InfosProfil
  plafond: number
  parAnnee: Record<string, number>
  derniere: { numero: string; date: string } | null
}

const vide = (v: string | null | undefined) => !String(v ?? '').trim()

const liste = (mots: string[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots[mots.length - 1]}` : mots[0])

// Ce qui doit figurer sur toute facture : ton nom et ton NIF, le NIF d'un client professionnel.
export function bloquants(profil: Pick<Profil, 'nom' | 'nif'>, client: Pick<Client, 'type' | 'nom' | 'nif' | 'id'> | undefined): Controle[] {
  const sortie: Controle[] = []
  const lienProfil = { label: 'Ouvrir Mes informations', href: '/mes-informations' }
  if (vide(profil.nom)) sortie.push({ genre: 'bloque', titre: 'Ton nom manque', texte: 'Ajoute-le dans Mes informations : il doit figurer sur chaque facture.', lien: lienProfil })
  if (vide(profil.nif)) sortie.push({ genre: 'bloque', titre: 'Ton NIF manque', texte: 'Ajoute-le dans Mes informations : il doit figurer sur chaque facture.', lien: lienProfil })
  if (client && estSociete(client) && vide(client.nif))
    sortie.push({
      genre: 'bloque',
      titre: 'Le client professionnel n’a pas de NIF',
      texte: `Ajoute le NIF de ${client.nom} sur sa fiche, ou passe-le en particulier.`,
      lien: { label: 'Ouvrir la fiche client', href: `/clients/${client.id}` },
    })
  return sortie
}

export function controlerFacture(r: Reperes, client: Client | undefined, date: string, total: number, prochainNumero: string): Controle[] {
  const sortie = bloquants(r.profil, client)

  // Plafond : factures validées de l'année de la facture, plus celle-ci.
  const annee = date.slice(0, 4)
  const chiffre = (r.parAnnee[annee] ?? 0) + total
  if (r.plafond > 0 && chiffre > r.plafond)
    sortie.push({
      genre: 'attention',
      titre: 'Plafond du statut dépassé',
      texte: `Avec cette facture, ton chiffre d’affaires ${annee} passe à ${da(chiffre)}, au-dessus du plafond de ${da(r.plafond)} (${Math.round((chiffre / r.plafond) * 100)} %). Vois-le avec ton comptable avant d’émettre.`,
      lien: { label: 'Voir la fiscalité', href: '/fiscalite' },
    })

  if (r.derniere && date < r.derniere.date)
    sortie.push({
      genre: 'attention',
      titre: 'Date avant la dernière facture',
      texte: `La dernière facture validée, ${r.derniere.numero}, est datée du ${dateFr(r.derniere.date)}. Celle-ci prendra le numéro ${prochainNumero} avec une date antérieure.`,
    })

  // Mes informations : ce qui manque en plus du nom et du NIF ne bloque pas.
  if (!vide(r.profil.nom) && !vide(r.profil.nif)) {
    const manque = (
      [
        ['nin', 'ton NIN'],
        ['carte_numero', 'ton n° ANAE'],
        ['adresse', 'ton adresse'],
        ['rib', 'ton RIB'],
      ] as const
    )
      .filter(([cle]) => vide(r.profil[cle]))
      .map(([, mot]) => mot)
    sortie.push(
      manque.length
        ? { genre: 'attention', titre: 'Mes informations incomplètes', texte: `Il manque ${liste(manque)} sur la facture.`, lien: { label: 'Ouvrir Mes informations', href: '/mes-informations' } }
        : { genre: 'ok', titre: 'Mes informations complètes', texte: 'Nom, NIF, NIN, n° ANAE, adresse et RIB figureront sur la facture.' },
    )
  }

  // Client : un particulier n'a besoin que de son nom ; un professionnel, de ses identifiants.
  if (client && !(estSociete(client) && vide(client.nif))) {
    if (estSociete(client)) {
      const manque = (
        [
          ['nis', 'NIS'],
          ['rc', 'registre du commerce'],
          ['article_imposition', 'article d’imposition'],
        ] as const
      )
        .filter(([cle]) => vide(client[cle]))
        .map(([, mot]) => mot)
      sortie.push(
        manque.length
          ? { genre: 'attention', titre: 'Client incomplet', texte: `Il manque ${liste(manque)} sur la fiche de ${client.nom}.`, lien: { label: 'Ouvrir la fiche client', href: `/clients/${client.id}` } }
          : { genre: 'ok', titre: 'Client identifié', texte: 'NIF, NIS, registre du commerce et article d’imposition renseignés.' },
      )
    } else sortie.push({ genre: 'ok', titre: 'Client identifié', texte: 'Particulier : son nom suffit.' })
  }

  const rang: Record<GenreControle, number> = { bloque: 0, attention: 1, ok: 2 }
  return sortie.sort((a, b) => rang[a.genre] - rang[b.genre])
}
