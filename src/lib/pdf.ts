// Devis et factures en PDF (A4). Noir sur blanc, au nom de l'auto-entrepreneur, sans le logo Rubis.
// Ce fichier ne reçoit que des textes déjà mis en forme : il ne fait que la mise en page.
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  type DocumentProps,
} from "@react-pdf/renderer";
import {
  createElement as h,
  type ComponentProps,
  type ReactElement,
} from "react";

export type Rang = { label: string; valeur: string; fort?: boolean };

export type DonneesPdf = {
  genre: "Devis" | "Facture" | "Avoir";
  numero: string;
  // `logo` : image PNG ou JPEG en adresse « data: », posée au-dessus du nom.
  emetteur: {
    nom: string;
    activite: string;
    adresse: string;
    // Identifiants fiscaux : NIF, NIN, carte, article d'imposition.
    fiscal?: string[];
    pied: string;
    telephone: string;
    logo?: string;
  };
  client: { nom: string; lignes: string[] };
  meta: [string, string][];
  lignes: {
    designation: string;
    description: string;
    quantite: string;
    prix: string;
    remise: string;
    total: string;
  }[];
  avecRemise: boolean;
  conditions?: string[];
  totaux: Rang[];
  total: Rang;
  mention: string;
  enLettres?: string;
  encadre?: { titre: string; intro?: string; rangs: Rang[]; note?: string };
  paiement?: string[];
  signatures: [[string, string], [string, string]];
};

const ENCRE = "#1B1B1F";
const GRIS = "#66666E";
const FILET = "#E4E4E9";
const BORD = "#C4C4CC";
const DOUX = "#F6F6F8";
const GRAS = "Helvetica-Bold";

const s = StyleSheet.create({
  page: {
    paddingTop: 33,
    paddingHorizontal: 39,
    paddingBottom: 24,
    fontFamily: "Helvetica",
    fontSize: 10.5,
    lineHeight: 1.45,
    color: ENCRE,
  },
  bloc: { marginBottom: 12 },
  entre: { flexDirection: "row", justifyContent: "space-between" },
  logo: {
    height: 42,
    maxWidth: 180,
    objectFit: "contain",
    objectPosition: "left",
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  nom: { fontFamily: GRAS, fontSize: 15.75, lineHeight: 1.2 },
  genre: {
    fontFamily: GRAS,
    fontSize: 31.5,
    lineHeight: 1,
    textAlign: "right",
  },
  numero: { fontFamily: GRAS, fontSize: 12, textAlign: "right", marginTop: 3 },
  gris: { color: GRIS },
  petit: { fontSize: 9, color: GRIS },
  gras: { fontFamily: GRAS },
  parties: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10.5,
    borderTopWidth: 1.1,
    borderTopColor: ENCRE,
    borderBottomWidth: 0.75,
    borderBottomColor: FILET,
  },
  client: { fontFamily: GRAS, fontSize: 12 },
  metaRang: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 2,
  },
  metaLabel: { color: GRIS, marginRight: 12 },
  metaValeur: { fontFamily: GRAS, minWidth: 62, textAlign: "right" },
  th: { fontFamily: GRAS, fontSize: 9, color: GRIS, paddingBottom: 5 },
  tete: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: ENCRE,
  },
  rang: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 0.75,
    borderBottomColor: FILET,
    paddingVertical: 6.75,
  },
  cDesignation: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 9 },
  cQuantite: { width: 58, textAlign: "right" },
  cPrix: { width: 84, textAlign: "right" },
  cRemise: { width: 62, textAlign: "right" },
  cTotal: { width: 88, textAlign: "right" },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingVertical: 3,
  },
  regle: { height: 0.75, backgroundColor: ENCRE, marginVertical: 3 },
  grand: { fontFamily: GRAS, fontSize: 18, lineHeight: 1.1 },
  encadre: {
    backgroundColor: DOUX,
    borderRadius: 10.5,
    paddingVertical: 10.5,
    paddingHorizontal: 12,
  },
  titre: { fontFamily: GRAS, fontSize: 12, marginBottom: 4 },
  rangEncadre: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3.75,
  },
  signatures: { flexDirection: "row" },
  signature: {
    flexGrow: 1,
    flexBasis: 0,
    height: 69,
    borderWidth: 0.75,
    borderColor: BORD,
    borderRadius: 9,
    paddingVertical: 7.5,
    paddingHorizontal: 9,
  },
  pied: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.75,
    borderTopColor: FILET,
    paddingTop: 7.5,
    fontSize: 9,
    color: GRIS,
  },
});

type Style = NonNullable<ComponentProps<typeof View>["style"]>;
// `Text` existe aussi en version SVG dans la bibliothèque : on précise qu'il s'agit du texte de page.
const t = (style: Style, contenu: string) =>
  h(Text, { style } as never, contenu);

function rangTotal(r: Rang, grand = false) {
  return h(
    View,
    { style: s.total, key: r.label },
    t(r.fort ? s.gras : {}, r.label),
    t(grand ? s.grand : r.fort ? s.gras : {}, r.valeur),
  );
}

// Une pièce sur sa page A4 (elle continue sur la suivante si elle est longue).
function pagePdf(d: DonneesPdf, key?: number) {
  const largeurTotaux = d.genre === "Devis" ? 240 : 285;

  const entete = h(
    View,
    { style: [s.entre, s.bloc] },
    h(
      View,
      { style: { flexShrink: 1, paddingRight: 18 } },
      d.emetteur.logo
        ? h(Image, { src: d.emetteur.logo, style: s.logo })
        : null,
      t(s.nom, d.emetteur.nom),
      t({}, d.emetteur.activite),
      t(s.gris, d.emetteur.adresse),
      ...(d.emetteur.fiscal ?? []).map((l, i) =>
        h(Text, { key: `f${i}`, style: [s.petit, { marginTop: i === 0 ? 3 : 0 }] }, l),
      ),
    ),
    h(View, {}, t(s.genre, d.genre), t(s.numero, d.numero)),
  );

  const parties = h(
    View,
    { style: [s.parties, s.bloc] },
    h(
      View,
      { style: { flexShrink: 1, paddingRight: 18 } },
      t([s.petit, s.gras], "Client"),
      t(s.client, d.client.nom),
      ...d.client.lignes.map((l, i) => h(Text, { key: i }, l)),
    ),
    h(
      View,
      {},
      ...d.meta.map(([label, valeur]) =>
        h(
          View,
          { style: s.metaRang, key: label },
          t(s.metaLabel, label),
          t(s.metaValeur, valeur),
        ),
      ),
    ),
  );

  const tableau = h(
    View,
    { style: s.bloc },
    h(
      View,
      { style: s.tete },
      t([s.th, s.cDesignation], "Désignation"),
      t([s.th, s.cQuantite], "Quantité"),
      t([s.th, s.cPrix], "Prix unitaire"),
      d.avecRemise ? t([s.th, s.cRemise], "Remise") : null,
      t([s.th, s.cTotal], "Total"),
    ),
    ...d.lignes.map((l, i) =>
      h(
        View,
        { style: s.rang, key: i, wrap: false },
        h(
          View,
          { style: s.cDesignation },
          t(s.gras, l.designation),
          l.description ? t(s.petit, l.description) : null,
        ),
        t(s.cQuantite, l.quantite),
        t(s.cPrix, l.prix),
        d.avecRemise ? t(s.cRemise, l.remise) : null,
        t([s.cTotal, s.gras], l.total),
      ),
    ),
  );

  const totaux = h(
    View,
    { style: { width: largeurTotaux } },
    ...d.totaux.map((r) => rangTotal(r)),
    h(View, { style: s.regle }),
    rangTotal({ ...d.total, fort: true }, true),
    t([s.petit, { textAlign: "right" }], d.mention),
  );

  const sousTableau = d.conditions
    ? h(
        View,
        { style: [s.entre, s.bloc], wrap: false },
        h(
          View,
          {
            style: {
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: 0,
              paddingRight: 21,
            },
          },
          t(s.gras, "Conditions"),
          ...d.conditions.map((c, i) => h(Text, { key: i }, c)),
        ),
        totaux,
      )
    : h(
        View,
        { style: [s.bloc, { alignItems: "flex-end" }], wrap: false },
        totaux,
      );

  const lettres = d.enLettres
    ? h(
        Text,
        { style: s.bloc },
        d.genre === "Avoir"
          ? "Arrêté le présent avoir à la somme de "
          : "Arrêtée la présente facture à la somme de ",
        h(Text, { style: s.gras }, d.enLettres),
        ".",
      )
    : null;

  const encadre = d.encadre
    ? h(
        View,
        { style: [s.encadre, s.bloc], wrap: false },
        t(s.titre, d.encadre.titre),
        d.encadre.intro ? t(s.gris, d.encadre.intro) : null,
        ...d.encadre.rangs.map((r, i) =>
          h(
            View,
            {
              key: i,
              style: [
                s.rangEncadre,
                i < d.encadre!.rangs.length - 1
                  ? { borderBottomWidth: 0.75, borderBottomColor: FILET }
                  : {},
              ],
            },
            t(r.fort ? s.gras : {}, r.label),
            t(r.fort ? s.gras : {}, r.valeur),
          ),
        ),
        d.encadre.note ? t(s.petit, d.encadre.note) : null,
      )
    : null;

  const paiement = d.paiement?.length
    ? h(
        View,
        { style: s.bloc, wrap: false },
        t(s.gras, "Paiement du solde"),
        ...d.paiement.map((p, i) => h(Text, { key: i }, p)),
      )
    : null;

  const signatures = h(
    View,
    { style: [s.signatures, s.bloc], wrap: false },
    ...d.signatures.map(([titre, sous], i) =>
      h(
        View,
        { key: i, style: [s.signature, i === 0 ? { marginRight: 18 } : {}] },
        t(s.gras, titre),
        t(s.petit, sous),
      ),
    ),
  );

  const pied = h(
    View,
    { style: s.pied, wrap: false },
    t({ flexShrink: 1, paddingRight: 12 }, d.emetteur.pied),
    t({}, d.emetteur.telephone),
  );

  return h(
    Page,
    { size: "A4", style: s.page, key },
    entete,
    parties,
    tableau,
    sousTableau,
    lettres,
    encadre,
    paiement,
    signatures,
    h(View, { style: { flexGrow: 1 } }),
    pied,
  );
}

export function documentPdf(d: DonneesPdf): ReactElement<DocumentProps> {
  return h(
    Document,
    { title: `${d.genre} ${d.numero}`, author: d.emetteur.nom, language: "fr" },
    pagePdf(d),
  );
}

// Plusieurs pièces dans un seul PDF, à la suite, chacune sur sa page.
export function recueilPdf(
  titre: string,
  pieces: DonneesPdf[],
): ReactElement<DocumentProps> {
  return h(
    Document,
    { title: titre, author: pieces[0]?.emetteur.nom, language: "fr" },
    ...pieces.map((d, i) => pagePdf(d, i)),
  );
}
