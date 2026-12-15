// Export PDF d'une liste filtrée (maquette validée le 15/12/2026) : A4 paysage, noir sur blanc.
// En haut : son nom, le titre, la date d'export ; puis les filtres, les totaux en cases et la liste avec sa ligne Total.
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { createElement as h } from "react";
import { aujourdhui, dateFr } from "./calculs";
import { lireProfil } from "./donnees";

export type Case = { label: string; valeur: string; note?: string };

export type ListePdf = {
  titre: string;
  // Nom du fichier, sans « .pdf ».
  fichier: string;
  // Les filtres pris, déjà écrits : « Cette année (01/01/2026 – 31/12/2026) », « Client : MZ Immo »…
  filtres: string[];
  cases: Case[];
  colonnes: string[];
  // Les colonnes de montants, alignées à droite.
  droite?: number[];
  // Largeur relative de chaque colonne (1 par défaut).
  poids?: number[];
  lignes: string[][];
  total?: string[];
};

const ENCRE = "#1B1B1F";
const GRIS = "#66666E";
const FILET = "#E4E4E9";
const BORD = "#C4C4CC";
const GRAS = "Helvetica-Bold";

const s = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingHorizontal: 34,
    paddingBottom: 46,
    fontFamily: "Helvetica",
    fontSize: 9,
    lineHeight: 1.35,
    color: ENCRE,
  },
  entete: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: ENCRE,
  },
  nom: { fontFamily: GRAS, fontSize: 11 },
  gris: { color: GRIS },
  titre: {
    fontFamily: GRAS,
    fontSize: 20,
    lineHeight: 1.1,
    textAlign: "right",
  },
  filtres: { marginTop: 10, flexDirection: "row", flexWrap: "wrap" },
  cases: { flexDirection: "row", marginTop: 12, marginBottom: 14 },
  case: {
    flexGrow: 1,
    flexBasis: 0,
    borderWidth: 0.75,
    borderColor: BORD,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  valeur: { fontFamily: GRAS, fontSize: 13, lineHeight: 1.2 },
  tete: {
    flexDirection: "row",
    borderBottomWidth: 0.9,
    borderBottomColor: ENCRE,
  },
  th: {
    fontFamily: GRAS,
    color: GRIS,
    paddingVertical: 5,
    paddingHorizontal: 5,
  },
  rang: {
    flexDirection: "row",
    borderBottomWidth: 0.6,
    borderBottomColor: FILET,
  },
  td: { paddingVertical: 5, paddingHorizontal: 5 },
  vide: { paddingVertical: 14, color: GRIS },
  pied: {
    position: "absolute",
    bottom: 22,
    left: 34,
    right: 34,
    flexDirection: "row",
    justifyContent: "space-between",
    color: GRIS,
    fontSize: 8,
  },
});

function cellule(
  texte: string,
  i: number,
  d: ListePdf,
  gras = false,
  tete = false,
) {
  const style = [
    tete ? s.th : s.td,
    { flexGrow: d.poids?.[i] ?? 1, flexBasis: 0, flexShrink: 1 },
    d.droite?.includes(i) ? { textAlign: "right" as const } : {},
    gras ? { fontFamily: GRAS } : {},
  ];
  return h(Text, { key: i, style }, texte);
}

export async function reponsePdfListe(d: ListePdf): Promise<Response> {
  const profil = await lireProfil();
  const jour = aujourdhui();
  const doc = h(
    Document,
    { title: d.titre, author: profil.nom, language: "fr" },
    h(
      Page,
      { size: "A4", orientation: "landscape", style: s.page, wrap: true },
      h(
        View,
        { style: s.entete },
        h(
          View,
          null,
          h(Text, { style: s.nom }, profil.nom),
          profil.activite ? h(Text, { style: s.gris }, profil.activite) : null,
        ),
        h(
          View,
          null,
          h(Text, { style: s.titre }, d.titre),
          h(
            Text,
            { style: [s.gris, { textAlign: "right" }] },
            `Exporté le ${dateFr(jour)}`,
          ),
        ),
      ),
      h(
        Text,
        { style: s.filtres },
        h(Text, { style: s.gris }, "Filtres : "),
        d.filtres.length ? d.filtres.join(" · ") : "aucun, toute la liste",
      ),
      d.cases.length
        ? h(
            View,
            { style: s.cases },
            ...d.cases.map((c, i) =>
              h(
                View,
                { key: i, style: [s.case, i ? { marginLeft: 8 } : {}] },
                h(Text, { style: s.gris }, c.label),
                h(Text, { style: s.valeur }, c.valeur),
                c.note ? h(Text, { style: s.gris }, c.note) : null,
              ),
            ),
          )
        : h(View, { style: { height: 12 } }),
      h(
        View,
        { style: s.tete, fixed: true },
        ...d.colonnes.map((c, i) => cellule(c, i, d, false, true)),
      ),
      ...(d.lignes.length
        ? d.lignes.map((l, n) =>
            h(
              View,
              { key: n, style: s.rang, wrap: false },
              ...l.map((c, i) => cellule(c, i, d, i === 0)),
            ),
          )
        : [
            h(
              Text,
              { key: "vide", style: s.vide },
              "Rien ne correspond à ces filtres.",
            ),
          ]),
      d.total && d.lignes.length
        ? h(
            View,
            { style: s.rang, wrap: false },
            ...d.total.map((c, i) => cellule(c, i, d, true)),
          )
        : null,
      h(
        View,
        { style: s.pied, fixed: true },
        h(Text, null, d.titre),
        h(Text, {
          render: ({
            pageNumber,
            totalPages,
          }: {
            pageNumber: number;
            totalPages: number;
          }) => `Page ${pageNumber} sur ${totalPages}`,
        }),
      ),
    ),
  );
  const pdf = await renderToBuffer(doc);
  const nom = d.fichier
    .replace(/[^\w\- ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nom}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

// « Cette année (01/01/2026 – 31/12/2026) », ou rien si toutes les dates.
export const textePeriode = (p: {
  cle: string;
  label: string;
  depuis: string | null;
  jusqua: string;
}) =>
  p.depuis ? `${p.label} (${dateFr(p.depuis)} – ${dateFr(p.jusqua)})` : "";
