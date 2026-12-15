import { aujourdhui, dateFr } from "@/lib/calculs";
import { csv } from "@/lib/csv";
import { listerClients, listerGroupes } from "@/lib/donnees";
import { da } from "@/lib/format";
import { reponsePdfListe, textePeriode } from "@/lib/pdf-liste";
import { periodeDe } from "@/lib/periodes";
import { createClient, utilisateur } from "@/lib/supabase/server";
import type { PaiementJournal } from "@/lib/types";

const MODES: Record<string, string> = {
  virement: "Virement",
  cheque: "Chèque",
  especes: "Espèces",
};
const STATUTS: Record<string, string> = {
  recu: "Reçu",
  depose: "Déposé",
  encaisse: "Encaissé",
  rejete: "Rejeté",
};

// Les paiements et chèques, avec les mêmes filtres que la page, à ouvrir dans un tableur (15/12/2026).
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur();
  if (!moi) return new Response("Connexion requise", { status: 401 });
  const q = new URL(requete.url).searchParams;
  const g = (k: string) => q.get(k) ?? "";
  const periode = periodeDe(g("periode"), g("du"), g("au"), aujourdhui());
  const supabase = await createClient();
  const [{ data }, clients, groupes] = await Promise.all([
    supabase
      .from("paiements_vue")
      .select("*")
      .order("date", { ascending: false }),
    listerClients(),
    listerGroupes(),
  ]);
  const groupeDe = new Map(clients.map((c) => [c.id, c.groupe_id]));
  const client = g("client");
  const mot = g("q").trim().toLowerCase();
  const liste = ((data ?? []) as PaiementJournal[])
    .filter(
      (p) =>
        !client ||
        (client.startsWith("g:")
          ? groupeDe.get(p.client_id) === client.slice(2)
          : p.client_id === client),
    )
    .filter(
      (p) =>
        !periode.depuis ||
        (p.date >= periode.depuis && p.date <= periode.jusqua),
    )
    .filter((p) => !g("mode") || p.mode === g("mode"))
    .filter(
      (p) =>
        !g("cheque") ||
        (p.mode === "cheque" && p.cheque_statut === g("cheque")),
    )
    .filter(
      (p) =>
        !mot ||
        [p.facture_numero, p.client_nom, p.cheque_numero].some((x) =>
          (x ?? "").toLowerCase().includes(mot),
        ),
    );
  if (q.get("format") === "pdf") {
    const nomClient = client.startsWith("g:")
      ? `Groupe ${groupes.find((x) => x.id === client.slice(2))?.nom ?? ""}`
      : (clients.find((x) => x.id === client)?.nom ?? "");
    const somme = (l: PaiementJournal[]) =>
      l.reduce((s, p) => s + p.montant, 0);
    const encaisses = liste.filter((p) => p.cheque_statut !== "rejete");
    const recus = liste.filter(
      (p) => p.mode === "cheque" && p.cheque_statut === "recu",
    );
    const deposes = liste.filter(
      (p) => p.mode === "cheque" && p.cheque_statut === "depose",
    );
    const rejetes = liste.filter((p) => p.cheque_statut === "rejete");
    return reponsePdfListe({
      titre: "Paiements et chèques",
      fichier: `Paiements${periode.depuis ? ` ${periode.depuis} ${periode.jusqua}` : ""}`,
      filtres: [
        textePeriode(periode),
        client ? `Client : ${nomClient}` : "",
        g("mode") ? `Mode : ${MODES[g("mode")] ?? g("mode")}` : "",
        g("cheque") ? `Chèque : ${STATUTS[g("cheque")] ?? g("cheque")}` : "",
        mot ? `Recherche : « ${g("q")} »` : "",
      ].filter(Boolean),
      cases: [
        {
          label: "Encaissé",
          valeur: da(somme(encaisses)),
          note: `${encaisses.length} paiement${encaisses.length > 1 ? "s" : ""}`,
        },
        { label: "Chèques reçus", valeur: da(somme(recus)), note: "à déposer" },
        {
          label: "Chèques déposés",
          valeur: da(somme(deposes)),
          note: "en attente de la banque",
        },
        {
          label: "Rejetés",
          valeur: da(somme(rejetes)),
          note: rejetes.length
            ? `${rejetes.length} chèque${rejetes.length > 1 ? "s" : ""}`
            : "aucun",
        },
      ],
      colonnes: [
        "Date",
        "Facture",
        "Client",
        "Mode",
        "N° de chèque",
        "Montant",
        "Statut",
      ],
      droite: [5],
      poids: [0.9, 1.1, 2.2, 0.9, 1.1, 1.1, 0.9],
      lignes: liste.map((p) => [
        dateFr(p.date),
        p.facture_numero,
        p.client_nom,
        MODES[p.mode] ?? p.mode,
        p.cheque_numero ?? "",
        da(p.montant),
        p.mode === "cheque"
          ? (STATUTS[p.cheque_statut ?? "recu"] ?? "")
          : "Encaissé",
      ]),
      total: ["Total", "", "", "", "", da(somme(encaisses)), ""],
    });
  }
  const lignes = [
    [
      "Paiements et chèques",
      periode.depuis
        ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}`
        : "Toutes les dates",
    ],
    [],
    [
      "Date",
      "Facture",
      "Client",
      "Mode",
      "N° de chèque",
      "Montant en DA",
      "Statut",
    ],
    ...liste.map((p) => [
      dateFr(p.date),
      p.facture_numero,
      p.client_nom,
      MODES[p.mode] ?? p.mode,
      p.cheque_numero ?? "",
      p.montant,
      p.mode === "cheque"
        ? (STATUTS[p.cheque_statut ?? "recu"] ?? "")
        : "Encaissé",
    ]),
    [],
    [
      "Total",
      "",
      "",
      "",
      "",
      liste
        .filter((p) => p.cheque_statut !== "rejete")
        .reduce((s, p) => s + p.montant, 0),
    ],
  ];
  return new Response(csv(lignes), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="rubis-paiements.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
