import { aujourdhui, dateFr } from "@/lib/calculs";
import { nomCategorie } from "@/lib/categories";
import { csv } from "@/lib/csv";
import {
  lireProfil,
  listerClients,
  listerDevis,
  listerFactures,
} from "@/lib/donnees";
import { da } from "@/lib/format";
import { reponsePdfListe, textePeriode } from "@/lib/pdf-liste";
import { enDa as enDaProjet } from "@/lib/projets";
import { lireTresorerie, tauxDuProfil } from "@/lib/donnees-tresorerie";
import { periodeDe } from "@/lib/periodes";
import { TITRES, lignesTresorerie } from "@/lib/tresorerie";
import { utilisateur } from "@/lib/supabase/server";

// Les mouvements de la trésorerie, avec les mêmes filtres que la page, à ouvrir dans un tableur (15/12/2026).
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur();
  if (!moi) return new Response("Connexion requise", { status: 401 });
  const q = new URL(requete.url).searchParams;
  const g = (k: string) => q.get(k) ?? "";
  const periode = periodeDe(g("periode"), g("du"), g("au"), aujourdhui());
  const [t, factures, devis] = await Promise.all([
    lireTresorerie(),
    listerFactures({ brouillons: true }),
    listerDevis(),
  ]);
  const mvt = new Map(t.mouvements.map((m) => [m.id, m]));
  const clientFacture = new Map(factures.map((x) => [x.id, x.client_id]));
  const clientDevis = new Map(devis.map((x) => [x.id, x.client_id]));
  const factureDuPaiement = new Map(
    t.paiements.map((p) => [p.id, p.facture_id]),
  );
  const clientDe = (id: string) => {
    const m = mvt.get(id);
    if (m)
      return (
        (m.facture_id && clientFacture.get(m.facture_id)) ||
        (m.devis_id && clientDevis.get(m.devis_id)) ||
        ""
      );
    const fa = factureDuPaiement.get(id);
    return fa ? (clientFacture.get(fa) ?? "") : "";
  };
  const mot = g("q").trim().toLowerCase();
  const lignes = lignesTresorerie(
    t.comptes,
    t.mouvements,
    t.paiements,
    t.nomsBC,
  )
    .filter(
      (l) => !g("compte") || l.deId === g("compte") || l.versId === g("compte"),
    )
    .filter(
      (l) =>
        !periode.depuis ||
        (l.date >= periode.depuis && l.date <= periode.jusqua),
    )
    .filter(
      (l) =>
        !g("type") ||
        (g("type") === "paiement"
          ? l.genre === "paiement"
          : l.genre === g("type")),
    )
    .filter(
      (l) =>
        !g("categorie") || (mvt.get(l.id)?.categorie ?? "") === g("categorie"),
    )
    .filter((l) => !g("client") || clientDe(l.id) === g("client"))
    .filter(
      (l) =>
        !mot ||
        [l.titre, l.detail, l.de, l.vers].some((x) =>
          x.toLowerCase().includes(mot),
        ),
    );
  if (q.get("format") === "pdf") {
    const [profil, clients] = await Promise.all([
      lireProfil(),
      listerClients(),
    ]);
    const taux = tauxDuProfil(profil);
    const enDaL = (l: (typeof lignes)[number]) =>
      enDaProjet(l.montant, l.devise, taux) ?? 0;
    const entrees = lignes
      .filter((l) => l.sens === "entree")
      .reduce((s, l) => s + enDaL(l), 0);
    const sorties = lignes
      .filter((l) => l.sens === "sortie")
      .reduce((s, l) => s + enDaL(l), 0);
    const sadaka = lignes
      .filter((l) => mvt.get(l.id)?.categorie === "sadaka")
      .reduce((s, l) => s + enDaL(l), 0);
    const filtre = !!(
      g("q") ||
      g("compte") ||
      g("type") ||
      g("categorie") ||
      g("client") ||
      periode.cle
    );
    const montant = (n: number, d: string) =>
      d === "DZD"
        ? da(n)
        : `${n.toFixed(2).replace(".", ",")} ${d === "USD" ? "$" : "€"}`;
    return reponsePdfListe({
      titre: "Mouvements",
      fichier: `Tresorerie${periode.depuis ? ` ${periode.depuis} ${periode.jusqua}` : ""}`,
      filtres: [
        textePeriode(periode),
        g("compte")
          ? `Compte : ${t.comptes.find((c) => c.id === g("compte"))?.nom ?? ""}`
          : "",
        g("type")
          ? `Type : ${g("type") === "paiement" ? "Paiements de factures" : (TITRES[g("type") as keyof typeof TITRES] ?? g("type"))}`
          : "",
        g("categorie") ? `Catégorie : ${nomCategorie(g("categorie"))}` : "",
        g("client")
          ? `Client : ${clients.find((c) => c.id === g("client"))?.nom ?? ""}`
          : "",
        mot ? `Recherche : « ${g("q")} »` : "",
      ].filter(Boolean),
      cases: filtre
        ? [
            {
              label: "Entrées",
              valeur: da(entrees),
              note: `${lignes.filter((l) => l.sens === "entree").length} mouvement(s)`,
            },
            {
              label: "Sorties",
              valeur: da(sorties),
              note: "en DA, devises au taux de Mes informations",
            },
            {
              label: "Solde",
              valeur: `${entrees - sorties >= 0 ? "+" : "−"} ${da(Math.abs(entrees - sorties))}`,
              note: "Entrées moins sorties",
            },
            { label: "Sadaka", valeur: da(sadaka), note: "sur la période" },
          ]
        : [],
      colonnes: [
        "Date",
        "Mouvement",
        "Détail",
        "De",
        "Vers",
        "Catégorie",
        "Montant",
        "Sens",
      ],
      droite: [6],
      poids: [0.8, 1.4, 2.2, 1.2, 1.2, 1.1, 1.1, 0.7],
      lignes: lignes.map((l) => {
        const c = mvt.get(l.id)?.categorie;
        return [
          dateFr(l.date),
          l.titre,
          l.detail,
          l.de,
          l.vers,
          c ? nomCategorie(c) : "",
          montant(l.montant, l.devise),
          l.sens === "entree"
            ? "Entrée"
            : l.sens === "sortie"
              ? "Sortie"
              : "Passage",
        ];
      }),
    });
  }
  const sortie = [
    [
      "Mouvements",
      periode.depuis
        ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}`
        : "Toutes les dates",
    ],
    [],
    [
      "Date",
      "Mouvement",
      "Détail",
      "De",
      "Vers",
      "Catégorie",
      "Montant",
      "Devise",
      "Sens",
    ],
    ...lignes.map((l) => {
      const c = mvt.get(l.id)?.categorie;
      return [
        dateFr(l.date),
        l.titre,
        l.detail,
        l.de,
        l.vers,
        c ? nomCategorie(c) : "",
        l.montant,
        l.devise,
        l.sens === "entree"
          ? "Entrée"
          : l.sens === "sortie"
            ? "Sortie"
            : "Passage",
      ];
    }),
  ];
  return new Response(csv(sortie), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="rubis-tresorerie.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
