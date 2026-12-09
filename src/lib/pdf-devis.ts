// Le devis en PDF, au design validé le 05/12/2026 (proposition A « Rubis ») : bandeau rubis en tête, client et dates en deux blocs,
// prestations sous un en-tête teinté, total dans un aplat rubis à côté des conditions de paiement, somme en lettres, pages numérotées.
// Page 2, quand le devis en a un : le plan, en frise jour par jour, puis ce que le client prépare. Les factures gardent leur PDF.
import { Document, Font, Image, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer'
import { createElement as h, type ComponentProps, type ReactElement, type ReactNode } from 'react'
import { ajouterAns, dateFr, ecrireQuantite, ecrireRemise, enDinars, montantRemiseGlobale, totaux } from './calculs'
import { emetteur } from './documents'
import { estSociete } from './espace'
import { da } from './format'
import { jourEtMois, pastilleJour, type EtapePlan, type PlanDevis, nomsEtapes } from './plan'
import type { Client, Devis, Profil } from './types'

const FORT = '#9B2335'
const TEINTE = '#FBECEC'
const FRISE = '#EFC6CB'
const DOUX = '#F7F4F4'
const ENCRE = '#1B1B1F'
const GRIS = '#5E5E66'
const FILET = '#E6E1E2'
const BORD = '#D8CDCF'
// Blanc à 84 % et à 16 % posés sur le rubis : textes secondaires du bandeau, pastille du numéro.
const CLAIR = '#EFDCDF'
const VOILE = '#AB4655'
const BLANC = '#FFFFFF'
const GRAS = 'Helvetica-Bold'

// Pas de coupure des mots en fin de ligne : la césure automatique coupe mal le français (« con-solidé »).
Font.registerHyphenationCallback((mot) => [mot])

const s = StyleSheet.create({
  page: { fontFamily: 'Helvetica', fontSize: 10.5, lineHeight: 1.45, color: ENCRE, paddingTop: 30, paddingBottom: 50 },
  bandeau: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: -30,
    paddingTop: 27,
    paddingBottom: 16.5,
    paddingHorizontal: 39,
    backgroundColor: FORT,
  },
  emetteur: { flexShrink: 1, flexDirection: 'row', alignItems: 'flex-end', paddingRight: 18 },
  logoBoite: { backgroundColor: BLANC, borderRadius: 7.5, padding: 4.5, marginRight: 10.5 },
  logo: { height: 36, maxWidth: 120, objectFit: 'contain' },
  nom: { fontFamily: GRAS, fontSize: 16.5, lineHeight: 1.2, color: BLANC },
  clair: { color: CLAIR },
  fiscal: { color: CLAIR, fontSize: 9 },
  genre: { fontFamily: GRAS, fontSize: 34.5, lineHeight: 1, color: BLANC, textAlign: 'right' },
  numero: { alignSelf: 'flex-end', marginTop: 6, backgroundColor: VOILE, borderRadius: 9, paddingVertical: 2.25, paddingHorizontal: 9 },
  numeroTexte: { fontFamily: GRAS, fontSize: 11.25, color: BLANC },
  version: { fontFamily: GRAS, fontSize: 10.5, color: CLAIR, marginTop: 4, textAlign: 'right' },
  corps: { paddingTop: 18, paddingHorizontal: 39 },
  // 10 entre les blocs (12 avant le 06/12/2026) : avec la remise sur le total, le devis NDWI tient encore sur une page.
  bloc: { marginBottom: 10 },
  rangee: { flexDirection: 'row' },
  gras: { fontFamily: GRAS },
  boite: { borderWidth: 0.75, borderColor: FILET, borderRadius: 9, paddingVertical: 10.5, paddingHorizontal: 12 },
  boiteClient: { flexGrow: 1.45, flexShrink: 1, flexBasis: 0, marginRight: 10.5 },
  boiteDates: { flexGrow: 1, flexBasis: 0, justifyContent: 'center', backgroundColor: TEINTE, borderRadius: 9, paddingVertical: 10.5, paddingHorizontal: 12 },
  etiquette: { fontFamily: GRAS, fontSize: 9, color: FORT },
  client: { fontFamily: GRAS, fontSize: 12.75, lineHeight: 1.3 },
  metaRang: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 1.5 },
  titreSection: { fontFamily: GRAS, fontSize: 12, color: FORT, marginBottom: 6 },
  tete: { flexDirection: 'row', backgroundColor: TEINTE, paddingVertical: 6, paddingHorizontal: 7.5 },
  th: { fontFamily: GRAS, fontSize: 9, color: FORT },
  rang: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 7.5, borderBottomWidth: 0.75, borderBottomColor: FILET },
  cDesignation: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 9 },
  cQuantite: { width: 52, textAlign: 'right' },
  cPrix: { width: 80, textAlign: 'right' },
  cRemise: { width: 58, textAlign: 'right' },
  cTotal: { width: 82, textAlign: 'right' },
  description: { fontSize: 9.4, color: GRIS },
  boiteConditions: { flexGrow: 1, flexBasis: 0, marginRight: 10.5 },
  titreBoite: { fontFamily: GRAS, fontSize: 11.25, color: FORT, marginBottom: 4.5 },
  ligneMontant: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  note: { fontSize: 9, color: GRIS, marginTop: 1.5 },
  boiteTotal: { width: 217.5, justifyContent: 'center', backgroundColor: FORT, borderRadius: 9, paddingVertical: 12, paddingHorizontal: 13.5 },
  totalClair: { fontSize: 9, color: CLAIR },
  totalLabel: { fontFamily: GRAS, fontSize: 9.75, color: CLAIR },
  totalMontant: { fontFamily: GRAS, fontSize: 25.5, lineHeight: 1.1, color: BLANC },
  encadre: { backgroundColor: DOUX, borderRadius: 10.5, paddingVertical: 10.5, paddingHorizontal: 13.5 },
  signature: { flexGrow: 1, flexBasis: 0, height: 72, borderWidth: 0.75, borderColor: BORD, borderRadius: 9, paddingVertical: 7.5, paddingHorizontal: 10.5 },
  petit: { fontSize: 9, color: GRIS },
  // Pied de page fixé en bas de chaque page : il ne crée jamais une page à lui seul.
  pied: {
    position: 'absolute',
    bottom: 18,
    left: 39,
    right: 39,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 0.75,
    borderTopColor: FILET,
    paddingTop: 7.5,
    fontSize: 9,
    color: GRIS,
  },
  numeroPage: { marginLeft: 12, fontFamily: GRAS, color: FORT },
  identifiants: { fontSize: 9.75 },
  // Le plan.
  planTitre: { fontFamily: GRAS, fontSize: 19.5, lineHeight: 1.2 },
  planSous: { fontFamily: GRAS, color: FORT, marginTop: 3 },
  planIntro: { marginTop: 4.5 },
  frise: { position: 'relative', marginTop: 15, marginBottom: 4.5 },
  friseTrait: { position: 'absolute', left: 21.75, top: 22.5, bottom: 22.5, width: 1.5, backgroundColor: FRISE },
  etape: { flexDirection: 'row', marginBottom: 10.5 },
  pastille: { width: 45, height: 45, alignItems: 'center', justifyContent: 'center', backgroundColor: TEINTE, borderWidth: 3, borderColor: BLANC, borderRadius: 10.5 },
  pastilleJour: { fontFamily: GRAS, fontSize: 17.25, lineHeight: 1, color: FORT },
  pastilleNom: { fontFamily: GRAS, fontSize: 9, color: FORT },
  etapeTexte: { flexGrow: 1, flexShrink: 1, flexBasis: 0, marginLeft: 13.5, paddingTop: 1.5 },
  etapeTete: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 2.25 },
  libelle: { backgroundColor: FORT, borderRadius: 8, paddingVertical: 1.5, paddingHorizontal: 6.75, marginRight: 7.5 },
  libelleTexte: { fontFamily: GRAS, fontSize: 9, color: BLANC },
  etapeTitre: { fontFamily: GRAS, fontSize: 12.75, lineHeight: 1.3, marginRight: 7.5 },
  precision: { borderWidth: 0.75, borderColor: FILET, borderRadius: 8, paddingVertical: 0.75, paddingHorizontal: 6 },
  precisionTexte: { fontSize: 9, color: GRIS },
  etapeDetail: { fontSize: 9.75 },
  etapeAppel: { fontFamily: GRAS, fontSize: 9.75, color: FORT },
  liste: { flexDirection: 'row', flexWrap: 'wrap' },
  element: { width: '50%', flexDirection: 'row', paddingRight: 15, marginBottom: 4.5 },
  caseVide: { width: 9, height: 9, marginTop: 2.25, marginRight: 6, borderWidth: 1.1, borderColor: FORT, borderRadius: 2.25 },
  elementTexte: { flexShrink: 1, fontSize: 9.75 },
})

type Style = NonNullable<ComponentProps<typeof View>['style']>
// `Text` existe aussi en version SVG dans la bibliothèque : on précise qu'il s'agit du texte de page.
const t = (style: Style, contenu: ReactNode, key?: string | number) => h(Text, { style, key } as never, contenu)
const ligneMontant = (label: string, valeur: string, key: string, clair = false) =>
  h(View, { style: s.ligneMontant, key }, t(clair ? s.totalClair : {}, label), t(clair ? [s.totalClair, s.gras] : s.gras, valeur))

type Emetteur = ReturnType<typeof emetteur>

// Le client : son contact, son adresse, puis ses identifiants d'entreprise sur deux lignes.
function client2(c: Client | null): { lignes: string[]; identifiants: string[] } {
  if (!c) return { lignes: [], identifiants: [] }
  const identifiants = estSociete(c)
    ? [
        [c.nif && `NIF ${c.nif}`, c.nis && `NIS ${c.nis}`],
        [c.rc && `RC ${c.rc}`, c.article_imposition && `Art. d’imposition ${c.article_imposition}`],
      ]
        .map((l) => l.filter(Boolean).join('   '))
        .filter(Boolean)
    : []
  return { lignes: [c.contact, c.adresse].filter((l): l is string => Boolean(l)), identifiants }
}

// À partir de la version 2 d'un devis, « Version 2 » s'écrit sous le numéro.
function bandeau(titre: string, numero: string, em: Emetteur, version?: number | null) {
  return h(
    View,
    { style: s.bandeau },
    h(
      View,
      { style: s.emetteur },
      em.logo ? h(View, { style: s.logoBoite }, h(Image, { src: em.logo, style: s.logo })) : null,
      h(
        View,
        { style: { flexShrink: 1 } },
        t(s.nom, em.nom),
        t(s.clair, em.activite),
        em.adresse ? t(s.clair, em.adresse) : null,
        ...(em.fiscal ?? []).map((l, i) => t([s.fiscal, { marginTop: i === 0 ? 3 : 0 }], l, `f${i}`)),
      ),
    ),
    h(
      View,
      { style: { alignItems: 'flex-end' } },
      t(s.genre, titre),
      h(View, { style: s.numero }, t(s.numeroTexte, numero)),
      version && version > 1 ? t(s.version, `Version ${version}`) : null,
    ),
  )
}

// Le numéro de page est écrit d'avance (« Page 1 sur 2 ») : la bibliothèque n'affiche pas un numéro calculé
// quand la page a un interligne. Un devis très long, sur deux feuilles, garderait « Page 1 » sur les deux.
const piedDePage = (em: Emetteur, page: string) =>
  h(View, { style: s.pied, fixed: true } as never, t({ flexShrink: 1, paddingRight: 12 }, em.pied), h(View, { style: s.rangee }, t({}, em.telephone), t(s.numeroPage, page)))

function pageDevis(devis: Devis, client: Client | null, profil: Profil, em: Emetteur, page: string, version?: number | null) {
  const tt = totaux(devis.lignes)
  const avecRemise = tt.remise > 0
  // Remise sur le total : les prix des prestations restent les mêmes, elle s'écrit dans les totaux.
  const remiseTotal = montantRemiseGlobale(tt.total, devis.remise_type ?? null, Number(devis.remise_valeur ?? 0))
  const total = tt.total - remiseTotal
  const acompte = Math.round((total * devis.acompte_pct) / 100)
  const conditions: [string, string][] =
    devis.acompte_pct > 0 && devis.acompte_pct < 100
      ? [
          [`Acompte de ${devis.acompte_pct} % à la commande`, da(acompte)],
          ['Solde à la livraison', da(total - acompte)],
        ]
      : devis.acompte_pct >= 100
        ? [['Paiement à la commande', da(total)]]
        : [['Paiement à la livraison', da(total)]]
  const meta: [string, string][] = [['Date du devis', dateFr(devis.date)]]
  if (devis.valable_jusqu) meta.push(['Valable jusqu’au', dateFr(devis.valable_jusqu)])
  const totalAnnuel = devis.annuels.reduce((a, x) => a + x.prix_an, 0)

  const coordonnees = client2(client)
  const parties = h(
    View,
    { style: [s.rangee, s.bloc] },
    h(
      View,
      { style: [s.boite, s.boiteClient] },
      t(s.etiquette, 'Client'),
      t(s.client, client?.nom ?? devis.client_nom),
      ...coordonnees.lignes.map((l, i) => t({}, l, `l${i}`)),
      ...coordonnees.identifiants.map((l, i) => t(s.identifiants, l, `i${i}`)),
    ),
    h(View, { style: s.boiteDates }, ...meta.map(([label, valeur]) => h(View, { style: s.metaRang, key: label }, t({}, label), t(s.gras, valeur)))),
  )

  const prestations = h(
    View,
    { style: s.bloc },
    t(s.titreSection, 'Prestations'),
    h(
      View,
      { style: s.tete },
      t([s.th, s.cDesignation], 'Désignation'),
      t([s.th, s.cQuantite], 'Quantité'),
      t([s.th, s.cPrix], 'Prix unitaire'),
      avecRemise ? t([s.th, s.cRemise], 'Remise') : null,
      t([s.th, s.cTotal], 'Total'),
    ),
    ...devis.lignes.map((l, i) =>
      h(
        View,
        { style: s.rang, key: i, wrap: false },
        h(View, { style: s.cDesignation }, t(s.gras, l.designation), l.description ? t(s.description, l.description) : null),
        t(s.cQuantite, ecrireQuantite(l.quantite, l.unite)),
        t(s.cPrix, da(l.prix_unitaire)),
        avecRemise ? t(s.cRemise, ecrireRemise(l.remise_type, l.remise_valeur) + (l.remise_type === 'da' ? ' DA' : '')) : null,
        t([s.cTotal, s.gras], da(l.net)),
      ),
    ),
  )

  const sommes = h(
    View,
    { style: [s.rangee, s.bloc], wrap: false },
    h(
      View,
      { style: [s.boite, s.boiteConditions] },
      t(s.titreBoite, 'Conditions de paiement'),
      ...conditions.map(([label, valeur]) => ligneMontant(label, valeur, label)),
      t(s.note, 'Par virement, par chèque ou en espèces. Un paiement en espèces ajoute le droit de timbre.'),
    ),
    h(
      View,
      { style: s.boiteTotal },
      ...(avecRemise || remiseTotal > 0 ? [ligneMontant('Sous-total', da(tt.brut), 'brut', true)] : []),
      ...(avecRemise ? [ligneMontant('Remises', `- ${da(tt.remise)}`, 'remise', true)] : []),
      ...(remiseTotal > 0 ? [ligneMontant(avecRemise ? 'Remise sur le total' : 'Remise', `- ${da(remiseTotal)}`, 'remise-total', true)] : []),
      t(s.totalLabel, 'Total du devis'),
      t(s.totalMontant, da(total)),
      t(s.totalClair, devis.mention_tva || profil.mention_tva),
    ),
  )

  const lettres = h(Text, { style: s.bloc } as never, 'Arrêté le présent devis à la somme de ', t(s.gras, enDinars(total)), '.')

  const annuels = devis.annuels.length
    ? h(
        View,
        { style: [s.encadre, s.bloc], wrap: false },
        t(s.titreBoite, 'Paiements annuels'),
        t(s.petit, 'Après la mise en ligne, ces éléments se renouvellent chaque année.'),
        ...devis.annuels.map((a, i) => ligneMontant(a.nom, da(a.prix_an), `a${i}`)),
        ligneMontant('Total par an', da(totalAnnuel), 'total'),
        t(s.petit, `Première échéance : ${dateFr(devis.premiere_echeance ?? ajouterAns(devis.date, 1))}`),
      )
    : null

  // Dernier bloc de la page : sans marge dessous, pour ne pas le pousser seul sur une page de plus.
  const signatures = h(
    View,
    { style: s.rangee, wrap: false },
    h(View, { style: [s.signature, { marginRight: 12 }] }, t([s.gras, { color: FORT }], 'Le prestataire'), t(s.petit, profil.nom)),
    h(View, { style: s.signature }, t([s.gras, { color: FORT }], 'Bon pour accord'), t(s.petit, 'Date, signature et cachet du client')),
  )

  return h(
    Page,
    { size: 'A4', style: s.page, key: 'devis' },
    bandeau('Devis', devis.numero, em, version),
    h(View, { style: s.corps }, parties, prestations, sommes, lettres, annuels, signatures),
    piedDePage(em, page),
  )
}

function etape(e: EtapePlan, i: number, nom: string) {
  const jour = e.date ? pastilleJour(e.date) : null
  return h(
    View,
    { style: s.etape, key: i, wrap: false },
    h(View, { style: s.pastille }, t(s.pastilleJour, jour ? jour.jour : String(i + 1)), jour ? t(s.pastilleNom, jour.nom) : null),
    h(
      View,
      { style: s.etapeTexte },
      h(
        View,
        { style: s.etapeTete },
        h(View, { style: s.libelle }, t(s.libelleTexte, nom)),
        e.titre ? t(s.etapeTitre, e.titre) : null,
        e.precision ? h(View, { style: s.precision }, t(s.precisionTexte, e.precision)) : null,
      ),
      e.detail ? t(s.etapeDetail, e.detail) : null,
      e.appel ? t(s.etapeAppel, `Appel à l’action : ${e.appel}`) : null,
    ),
  )
}

function pagePlan(plan: PlanDevis, numero: string, em: Emetteur, page: string) {
  const noms = nomsEtapes(plan.etapes, plan.libelle)
  const titrePreparer = `À préparer de votre côté${plan.preparer_avant ? `, d’ici le ${jourEtMois(plan.preparer_avant)}` : ''}`
  return h(
    Page,
    { size: 'A4', style: s.page, key: 'plan' },
    bandeau('Plan', `Devis ${numero}`, em),
    h(
      View,
      { style: s.corps },
      plan.titre ? t(s.planTitre, plan.titre) : null,
      plan.sous_titre ? t(s.planSous, plan.sous_titre) : null,
      plan.intro ? t(s.planIntro, plan.intro) : null,
      plan.etapes.length
        ? h(View, { style: s.frise }, plan.etapes.length > 1 ? h(View, { style: s.friseTrait }) : null, ...plan.etapes.map((e, i) => etape(e, i, noms[i])))
        : null,
      plan.preparer.length
        ? h(
            View,
            { style: [s.encadre, s.bloc, plan.etapes.length ? {} : { marginTop: 15 }], wrap: false },
            t(s.titreBoite, titrePreparer),
            h(View, { style: s.liste }, ...plan.preparer.map((p, i) => h(View, { style: s.element, key: i }, h(View, { style: s.caseVide }), t(s.elementTexte, p)))),
          )
        : null,
    ),
    piedDePage(em, page),
  )
}

// Le devis, et son plan s'il en a un. `version` : le numéro de la version, écrit à partir de la deuxième.
export function devisPdf(devis: Devis, client: Client | null, profil: Profil, logo?: string, version?: number | null): ReactElement<DocumentProps> {
  const em = emetteur(profil, logo)
  return h(
    Document,
    { title: `Devis ${devis.numero}`, author: em.nom, language: 'fr' },
    pageDevis(devis, client, profil, em, `Page 1 sur ${devis.plan ? 2 : 1}`, version),
    devis.plan ? pagePlan(devis.plan, devis.numero, em, 'Page 2 sur 2') : null,
  )
}
