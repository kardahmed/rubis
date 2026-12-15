import { dateFr } from "@/lib/calculs";
import { csv } from "@/lib/csv";
import { lireDevisFiltres } from "@/lib/filtres-devis";
import { da } from "@/lib/format";
import { reponsePdfListe, textePeriode } from "@/lib/pdf-liste";
import { utilisateur } from "@/lib/supabase/server";

const ETATS: Record<string, string> = {
  brouillon: "Brouillon",
  envoye: "Envoyé",
  negociation: "En négociation",
  accepte: "Accepté",
  refuse: "Refusé",
};

// Les devis de la page, avec les mêmes filtres, à ouvrir dans un tableur (15/12/2026).
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur();
  if (!moi) return new Response("Connexion requise", { status: 401 });
  const q = new URL(requete.url).searchParams;
  const g = (k: string) => q.get(k) ?? "";
  const { liste, totaux, periode, clients, groupes, services } =
    await lireDevisFiltres({
      q: g("q"),
      client: g("client"),
      etat: g("etat"),
      activite: g("activite"),
      service: g("service"),
      periode: g("periode"),
      du: g("du"),
      au: g("au"),
    });
  if (q.get("format") === "pdf") {
    const c = g("client");
    const nomClient = c.startsWith("g:")
      ? `Groupe ${groupes.find((x) => x.id === c.slice(2))?.nom ?? ""}`
      : (clients.find((x) => x.id === c)?.nom ?? "");
    const n = (k: number) => `${k} devis`;
    return reponsePdfListe({
      titre: "Devis",
      fichier: `Devis${periode.depuis ? ` ${periode.depuis} ${periode.jusqua}` : ""}`,
      filtres: [
        textePeriode(periode),
        c ? `Client : ${nomClient}` : "",
        g("etat") ? `État : ${ETATS[g("etat")] ?? g("etat")}` : "",
        g("activite") ? `Activité : ${g("activite")}` : "",
        g("service")
          ? `Service : ${services.find((x) => x.id === g("service"))?.nom ?? ""}`
          : "",
        g("q") ? `Recherche : « ${g("q")} »` : "",
      ].filter(Boolean),
      cases: [
        { label: "Devis", valeur: da(totaux.total), note: n(totaux.nb) },
        {
          label: "Acceptés",
          valeur: da(totaux.acceptes),
          note: n(totaux.nbAcceptes),
        },
        {
          label: "En attente",
          valeur: da(totaux.attente),
          note: n(totaux.nbAttente),
        },
        {
          label: "Refusés",
          valeur: da(totaux.refuses),
          note: n(totaux.nbRefuses),
        },
      ],
      colonnes: ["Devis", "Client", "Date", "Activités", "Montant", "État"],
      droite: [4],
      poids: [1.1, 2.4, 0.9, 1.4, 1.2, 1],
      lignes: liste.map((d) => [
        d.numero,
        d.client_nom,
        dateFr(d.date),
        d.activites.join(" + "),
        da(d.total),
        ETATS[d.statut] ?? d.statut,
      ]),
      total: ["Total", "", "", "", da(totaux.total), ""],
    });
  }
  const lignes = [
    [
      "Devis",
      periode.depuis
        ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}`
        : "Toutes les dates",
    ],
    [],
    ["Devis", "Client", "Date", "Activités", "Montant en DA", "État"],
    ...liste.map((d) => [
      d.numero,
      d.client_nom,
      dateFr(d.date),
      d.activites.join(" + "),
      d.total,
      ETATS[d.statut] ?? d.statut,
    ]),
    [],
    ["Total", "", "", "", totaux.total],
  ];
  return new Response(csv(lignes), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="rubis-devis.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
