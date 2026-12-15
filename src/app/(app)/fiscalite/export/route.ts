import { aujourdhui, dateFr } from "@/lib/calculs";
import { csv } from "@/lib/csv";
import { lireDeclarations, lireProfil, listerPaiements } from "@/lib/donnees";
import { impot, limiteG12, limiteG12bis } from "@/lib/fiscal";
import { taux } from "@/lib/format";
import { MODES } from "@/lib/modes";
import { utilisateur } from "@/lib/supabase/server";
import type { ModePaiement } from "@/lib/types";

// Le récapitulatif fiscal d'un exercice, à ouvrir dans un tableur ou à remettre à un comptable :
// les chiffres clés, les démarches, puis le journal des encaissements du plus ancien au plus récent.
export async function GET(requete: Request) {
  const { id: moi } = await utilisateur();
  if (!moi) return new Response("Connexion requise", { status: 401 });

  const jour = aujourdhui();
  const cetteAnnee = Number(jour.slice(0, 4));
  const demande = Number(new URL(requete.url).searchParams.get("exercice"));
  const exercice =
    Number.isInteger(demande) && demande >= 2020 && demande <= cetteAnnee
      ? demande
      : cetteAnnee;

  const [paiements, profil, faites] = await Promise.all([
    listerPaiements(`${exercice}-01-01`, `${exercice}-12-31`),
    lireProfil(),
    lireDeclarations(exercice),
  ]);

  const chiffre = paiements.reduce((a, p) => a + p.montant, 0);
  const timbres = paiements.reduce((a, p) => a + p.timbre, 0);
  const tauxIfu = Number(profil.ifu_taux);
  const ifu = impot(chiffre, tauxIfu, profil.ifu_minimum);
  const activite = profil.activites[0];
  const parMode = (mode: ModePaiement) => {
    const liste = paiements.filter((p) => p.mode === mode);
    return [
      liste.reduce((a, p) => a + p.montant, 0),
      `${liste.length} paiement${liste.length > 1 ? "s" : ""}`,
    ] as const;
  };
  const etat = (type: string, faite: string, aFaire: string) =>
    faites[type] ? `${faite} le ${dateFr(faites[type])}` : aFaire;

  const lignes = [
    ["Récapitulatif fiscal", `Exercice ${exercice}`],
    ["Établi le", dateFr(jour)],
    ...(profil.nom ? [["Nom", profil.nom]] : []),
    ...(profil.nif ? [["NIF", profil.nif]] : []),
    ...(profil.carte_numero
      ? [["Carte auto-entrepreneur", profil.carte_numero]]
      : []),
    ...(activite || profil.activite
      ? [
          [
            "Activité déclarée",
            activite
              ? `${activite.nom}${activite.code ? ` (${activite.code})` : ""}`
              : profil.activite,
          ],
        ]
      : []),
    [],
    ["Chiffres de l’exercice", "Montant en DA", "Détail"],
    ["Encaissé", chiffre, "Sur un compte ou en main"],
    ["Encaissé par virement", ...parMode("virement")],
    ["Encaissé par chèque", ...parMode("cheque")],
    ["Encaissé en espèces", ...parMode("especes")],
    [
      "Droit de timbre collecté sur les espèces",
      timbres,
      "Non compris dans le chiffre d’affaires",
    ],
    [
      "IFU estimé",
      ifu.du,
      ifu.auMinimum
        ? `Minimum annuel (à ${taux(tauxIfu)} % : ${ifu.calcule} DA)`
        : `${taux(tauxIfu)} % du chiffre d’affaires encaissé`,
    ],
    ["CASNOS", profil.casnos, "Forfait annuel"],
    [],
    ["Démarches", "Date limite", "État"],
    [
      "Déclaration prévisionnelle G12",
      dateFr(limiteG12(exercice)),
      etat("g12", "Déposée", "À déposer"),
    ],
    [
      "Déclaration définitive G12 bis",
      dateFr(limiteG12bis(exercice)),
      etat("g12bis", "Déposée", "À déposer"),
    ],
    ["CASNOS", "", etat("casnos", "Payée", "À payer")],
    [],
    ["Journal des encaissements"],
    [
      "Date",
      "Facture",
      "Client",
      "Mode",
      "Montant en DA",
      "Droit de timbre en DA",
      "Chèque",
    ],
    ...[...paiements]
      .reverse()
      .map((p) => [
        dateFr(p.date),
        p.facture_numero,
        p.client_nom,
        MODES[p.mode],
        p.montant,
        p.timbre,
        p.mode === "cheque"
          ? [p.cheque_numero && `n° ${p.cheque_numero}`, p.cheque_banque]
              .filter(Boolean)
              .join(", ")
          : "",
      ]),
    ["Total", "", "", "", chiffre, timbres],
    [],
    [
      "Montants estimés à partir des encaissements enregistrés. À confirmer auprès de la recette des impôts ou d’un comptable.",
    ],
  ];

  return new Response(csv(lignes), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rubis-recapitulatif-${exercice}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
