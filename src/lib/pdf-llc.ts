// La facture de la LLC en PDF (A4), en anglais, pour ses clients hors d'Algérie (partie 3, lot 2, maquette du 05/12/2026).
// Même mise en page sobre que les factures de l'auto-entreprise : noir sur blanc, sans le logo Rubis.
import { Document, Link, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer'
import { createElement as h, type ComponentProps, type ReactElement } from 'react'
import { dateAnglais, montantAnglais, montantRemiseLlc, paysEnAnglais, totalAPayer, totalFacture, totalLigne, type ClientLlc, type FactureLlc, type Llc } from './llc'

const ENCRE = '#1B1B1F'
const GRIS = '#66666E'
const FILET = '#E4E4E9'
const DOUX = '#F6F6F8'
const ROUGE = '#C2343B'
const GRAS = 'Helvetica-Bold'

const s = StyleSheet.create({
  page: { paddingTop: 33, paddingHorizontal: 39, paddingBottom: 24, fontFamily: 'Helvetica', fontSize: 10.5, lineHeight: 1.45, color: ENCRE },
  bloc: { marginBottom: 12 },
  entre: { flexDirection: 'row', justifyContent: 'space-between' },
  nom: { fontFamily: GRAS, fontSize: 15.75, lineHeight: 1.2 },
  genre: { fontFamily: GRAS, fontSize: 31.5, lineHeight: 1, textAlign: 'right' },
  numero: { fontFamily: GRAS, fontSize: 12, textAlign: 'right', marginTop: 3 },
  gris: { color: GRIS },
  petit: { fontSize: 9, color: GRIS },
  gras: { fontFamily: GRAS },
  parties: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10.5, borderTopWidth: 1.1, borderTopColor: ENCRE, borderBottomWidth: 0.75, borderBottomColor: FILET },
  client: { fontFamily: GRAS, fontSize: 12 },
  metaRang: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 2 },
  metaLabel: { color: GRIS, marginRight: 12 },
  metaValeur: { fontFamily: GRAS, minWidth: 62, textAlign: 'right' },
  th: { fontFamily: GRAS, fontSize: 9, color: GRIS, paddingBottom: 5 },
  tete: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: ENCRE },
  rang: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.75, borderBottomColor: FILET, paddingVertical: 6.75 },
  cDescription: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 9 },
  cQuantite: { width: 48, textAlign: 'right' },
  cPrix: { width: 92, textAlign: 'right' },
  cTotal: { width: 96, textAlign: 'right' },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingVertical: 3 },
  regle: { height: 0.75, backgroundColor: ENCRE, marginVertical: 3 },
  grand: { fontFamily: GRAS, fontSize: 18, lineHeight: 1.1 },
  encadre: { backgroundColor: DOUX, borderRadius: 10.5, paddingVertical: 10.5, paddingHorizontal: 12 },
  titre: { fontFamily: GRAS, fontSize: 12, marginBottom: 4 },
  lien: { fontFamily: GRAS, color: ROUGE, textDecoration: 'none' },
  pied: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 0.75, borderTopColor: FILET, paddingTop: 7.5, fontSize: 9, color: GRIS },
})

type Style = NonNullable<ComponentProps<typeof View>['style']>
const t = (style: Style, contenu: string, key?: string | number) => h(Text, { style, key } as never, contenu)

// « quote » (31/12/2026) : le devis de la LLC, même page : « Quote », sa date et sa validité, sans le bloc de paiement.
// « order » (31/12/2026) : le bon de commande d'un budget Ads, « Purchase Order », sa date, sans échéance ni bloc de paiement.
// « credit » (31/12/2026) : l'avoir d'une facture de la LLC, « Credit Note », sa date, sans échéance ni bloc de paiement.
export function factureLlcPdf(f: FactureLlc, llc: Llc, client: ClientLlc | null, genre: 'invoice' | 'quote' | 'order' | 'credit' = 'invoice'): ReactElement<DocumentProps> {
  const avoir = genre === 'credit'
  const devis = genre === 'quote'
  const commande = genre === 'order' || avoir
  const titre = avoir ? 'Credit Note' : genre === 'order' ? 'Purchase Order' : devis ? 'Quote' : 'Invoice'
  const sousTotal = totalFacture(f.lignes)
  const remise = montantRemiseLlc(sousTotal, f.remise_type, f.remise_valeur)
  const total = totalAPayer(f)
  const m = (n: number) => montantAnglais(n, f.devise)
  const pays = paysEnAnglais(llc.pays)
  const contact = [llc.email, llc.telephone].filter(Boolean).join(', ')

  const entete = h(
    View,
    { style: [s.entre, s.bloc] },
    h(
      View,
      { style: { flexShrink: 1, paddingRight: 18 } },
      t(s.nom, llc.nom || 'LLC'),
      llc.adresse ? t({}, llc.adresse) : null,
      pays ? t({}, pays) : null,
      llc.email ? t(s.gris, llc.email) : null,
    ),
    h(View, {}, t(s.genre, titre), t(s.numero, f.numero ?? '')),
  )

  const lignesClient = client
    ? [client.adresse, client.pays && paysEnAnglais(client.pays), client.email, client.numero_fiscal && `Tax ID: ${client.numero_fiscal}`].filter((l): l is string => Boolean(l))
    : [paysEnAnglais(f.client_pays)].filter(Boolean)
  const meta: [string, string][] = [
    [avoir ? 'Credit note date' : commande ? 'Order date' : devis ? 'Quote date' : 'Invoice date', dateAnglais(f.date)],
    ...(commande ? [] : ([[devis ? 'Valid until' : 'Due date', dateAnglais(f.echeance)]] as [string, string][])),
    ['Currency', f.devise === 'EUR' ? 'Euros (EUR)' : 'US dollars (USD)'],
  ]
  const parties = h(
    View,
    { style: [s.parties, s.bloc] },
    h(View, { style: { flexShrink: 1, paddingRight: 18 } }, t([s.petit, s.gras], 'Bill to'), t(s.client, client?.nom ?? f.client_nom), ...lignesClient.map((l, i) => t({}, l, i))),
    h(View, {}, ...meta.map(([label, valeur]) => h(View, { style: s.metaRang, key: label }, t(s.metaLabel, label), t(s.metaValeur, valeur)))),
  )

  const objet = f.objet ? h(Text, { style: s.bloc }, h(Text, { style: s.gras }, 'Subject: '), f.objet) : null

  const tableau = h(
    View,
    { style: s.bloc },
    h(View, { style: s.tete }, t([s.th, s.cDescription], 'Description'), t([s.th, s.cQuantite], 'Qty'), t([s.th, s.cPrix], 'Unit price'), t([s.th, s.cTotal], 'Amount')),
    ...f.lignes.map((l, i) =>
      h(
        View,
        { style: s.rang, key: i, wrap: false },
        h(View, { style: s.cDescription }, t(s.gras, l.designation), l.detail ? t(s.petit, l.detail) : null),
        t(s.cQuantite, String(l.quantite)),
        t(s.cPrix, m(l.prix)),
        t([s.cTotal, s.gras], m(totalLigne(l))),
      ),
    ),
  )

  const totaux = h(
    View,
    { style: [s.bloc, { alignItems: 'flex-end' }], wrap: false },
    h(
      View,
      { style: { width: 260 } },
      h(View, { style: s.total }, t({}, 'Subtotal'), t({}, m(sousTotal))),
      ...(remise > 0 ? [h(View, { style: s.total, key: 'remise' }, t({}, f.remise_type === 'pct' ? `Discount (${f.remise_valeur}%)` : 'Discount'), t({}, `− ${m(remise)}`))] : []),
      h(View, { style: s.regle }),
      h(View, { style: s.total }, t(s.gras, avoir ? 'Total credited' : devis || commande ? 'Total' : 'Total due'), t(s.grand, m(total))),
    ),
  )

  // Comment payer : le lien Stripe, ou les coordonnées de la LLC pour un virement dans la devise de la facture.
  const coordonnees = (f.devise === 'EUR' ? llc.virement_eur : llc.virement_usd).split('\n').map((l) => l.trim()).filter(Boolean)
  const paiement =
    f.paiement === 'especes'
      ? h(View, { style: [s.encadre, s.bloc], wrap: false }, t(s.titre, 'Payment'), t({}, 'Payment method: cash.'))
      : f.paiement === 'stripe' && f.lien_stripe
      ? h(View, { style: [s.encadre, s.bloc], wrap: false }, t(s.titre, 'Pay online'), t({}, 'Pay by card with Stripe:'), h(Link, { src: f.lien_stripe, style: s.lien }, f.lien_stripe))
      : h(
          View,
          { style: [s.encadre, s.bloc], wrap: false },
          t(s.titre, 'Bank transfer'),
          ...(coordonnees.length ? coordonnees.map((l, i) => t({}, l, i)) : [t({}, `Bank details on request${llc.email ? `: ${llc.email}` : ''}.`)]),
          t(s.petit, `Please mention the invoice number ${f.numero ?? ''} with your payment.`),
        )

  const questions = contact ? t([s.gris, s.bloc], `Questions about this ${avoir ? 'credit note' : commande ? 'order' : devis ? 'quote' : 'invoice'}: ${contact}`) : null
  const pied = h(
    View,
    { style: s.pied, wrap: false },
    t({ flexShrink: 1, paddingRight: 12 }, [llc.nom, llc.adresse, pays].filter(Boolean).join(', ')),
    t({}, llc.ein ? `EIN ${llc.ein}` : ''),
  )

  return h(
    Document,
    { title: `${titre} ${f.numero ?? ''}`, author: llc.nom, language: 'en' },
    h(Page, { size: 'A4', style: s.page }, entete, parties, objet, tableau, totaux, devis || commande ? null : paiement, questions, h(View, { style: { flexGrow: 1 } }), pied),
  )
}
