import { dateFr } from "@/lib/calculs";
import { csv } from "@/lib/csv";
import { MODES } from "@/lib/modes";
import { lireFacturesFiltrees } from "@/lib/filtres-factures";
import { da } from "@/lib/format";
import { reponsePdfListe, textePeriode } from "@/lib/pdf-liste";
import { utilisateur } from "@/lib/supabase/server";

const ETATS: Record<string, string> = {
  brouillon: "Brouillon",
  nonpayee: "Non payée",
  partielle: "Partielle",
  retard: "En retard",
  payee: "Payée",
  annulee: "Annulée",
};

// Les factures de la page, avec les mêmes filtres, à ouvrir dans un tableur (15/12/2026).
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur();
  if (!moi) return new Response("Connexion requise", { status: 401 });
  const q = new URL(requete.url).searchParams;
  const g = (k: string) => q.get(k) ?? "";
  const { liste, totaux, periode, clients, groupes } =
    await lireFacturesFiltrees({
      q: g("q"),
      client: g("client"),
      etat: g("etat"),
      activite: g("activite"),
      mode: g("mode"),
      periode: g("periode"),
      du: g("du"),
      au: g("au"),
    });
  if (q.get("format") === "pdf") {
    const c = g("client");
    const nomClient = c.startsWith("g:")
      ? `Groupe ${groupes.find((x) => x.id === c.slice(2))?.nom ?? ""}`
      : (clients.find((x) => x.id === c)?.nom ?? "");
    const valides = liste.filter((f) => f.etat !== "brouillon");
    return reponsePdfListe({
      titre: "Factures",
      fichier: `Factures${periode.depuis ? ` ${periode.depuis} ${periode.jusqua}` : ""}`,
      filtres: [
        textePeriode(periode),
        c ? `Client : ${nomClient}` : "",
        g("etat") ? `État : ${ETATS[g("etat")] ?? g("etat")}` : "",
        g("activite") ? `Activité : ${g("activite")}` : "",
        g("mode")
          ? `Paiement : ${MODES[g("mode") as keyof typeof MODES] ?? g("mode")}`
          : "",
        g("q") ? `Recherche : « ${g("q")} »` : "",
      ].filter(Boolean),
      cases: [
        {
          label: "Facturé",
          valeur: da(totaux.facture),
          note: `${totaux.nb} facture${totaux.nb > 1 ? "s" : ""}`,
        },
        {
          label: "Encaissé",
          valeur: da(totaux.encaisse),
          note: totaux.facture
            ? `${Math.round((totaux.encaisse / totaux.facture) * 100)} %`
            : "",
        },
        {
          label: "Reste à payer",
          valeur: da(totaux.reste),
          note: `${totaux.nbOuvertes} facture${totaux.nbOuvertes > 1 ? "s" : ""}`,
        },
        {
          label: "En retard",
          valeur: da(totaux.retard),
          note: totaux.nbRetard
            ? `${totaux.nbRetard} facture${totaux.nbRetard > 1 ? "s" : ""}`
            : "aucune",
        },
      ],
      colonnes: [
        "Facture",
        "Client",
        "Date",
        "Échéance",
        "Activités",
        "Paiement",
        "Montant",
        "Payé",
        "Reste",
        "État",
      ],
      droite: [6, 7, 8],
      poids: [1.1, 2, 0.9, 0.9, 1.1, 0.9, 1.1, 1.1, 1.1, 0.9],
      lignes: valides.map((f) => [
        f.numero ?? "",
        f.client_nom,
        dateFr(f.date),
        dateFr(f.echeance),
        f.activites.join(" + "),
        f.mode_paiement ? MODES[f.mode_paiement] : "",
        da(f.total),
        da(f.paye),
        da(f.reste),
        ETATS[f.etat] ?? f.etat,
      ]),
      total: [
        "Total",
        "",
        "",
        "",
        "",
        "",
        da(totaux.facture),
        da(totaux.encaisse),
        da(totaux.reste),
        "",
      ],
    });
  }
  const lignes = [
    [
      "Factures",
      periode.depuis
        ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}`
        : "Toutes les dates",
    ],
    [],
    [
      "Facture",
      "Client",
      "Date",
      "Échéance",
      "Activités",
      "Paiement",
      "Montant en DA",
      "Payé en DA",
      "Reste en DA",
      "État",
    ],
    ...liste
      .filter((f) => f.etat !== "brouillon")
      .map((f) => [
        f.numero ?? "",
        f.client_nom,
        dateFr(f.date),
        dateFr(f.echeance),
        f.activites.join(" + "),
        f.mode_paiement ? MODES[f.mode_paiement] : "",
        f.total,
        f.paye,
        f.reste,
        ETATS[f.etat] ?? f.etat,
      ]),
    [],
    [
      "Total",
      "",
      "",
      "",
      "",
      "",
      totaux.facture,
      totaux.encaisse,
      totaux.reste,
    ],
  ];
  return new Response(csv(lignes), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rubis-factures${periode.depuis ? `-${periode.depuis}-${periode.jusqua}` : ""}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
