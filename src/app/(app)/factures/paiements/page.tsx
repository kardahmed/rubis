import type { Metadata } from "next";
import Link from "next/link";
import { ChoixDates } from "@/components/ChoixDates";
import { MenuFiltre } from "@/components/MenuFiltre";
import { Pastille } from "@/components/pastilles";
import { Entete, Icone, Tuiles, classeBouton } from "@/components/ui";
import { aujourdhui, dateFr } from "@/lib/calculs";
import { listerClients, listerGroupes } from "@/lib/donnees";
import { da } from "@/lib/format";
import { paramsPeriode, periodeDe } from "@/lib/periodes";
import { createClient } from "@/lib/supabase/server";
import type { PaiementJournal } from "@/lib/types";
import { avecPdf } from "@/lib/pdf-liste-lien";

export const metadata: Metadata = { title: "Paiements et chèques" };

const MODES: [string, string][] = [
  ["virement", "Virement"],
  ["cheque", "Chèque"],
  ["especes", "Espèces"],
];
const STATUTS: [string, string][] = [
  ["recu", "Reçu"],
  ["depose", "Déposé"],
  ["encaisse", "Encaissé"],
  ["rejete", "Rejeté"],
];
const un = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? "";

// Paiements et chèques (maquette validée le 15/12/2026) : client ou groupe, période, mode, statut du chèque.
export default async function Paiements({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const f = {
    q: un(sp.q),
    client: un(sp.client),
    mode: un(sp.mode),
    cheque: un(sp.cheque),
  };
  const jour = aujourdhui();
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au), jour);
  const supabase = await createClient();
  const [{ data }, clients, groupes] = await Promise.all([
    supabase
      .from("paiements_vue")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false }),
    listerClients(),
    listerGroupes(),
  ]);
  const tous = (data ?? []) as PaiementJournal[];
  const groupeDe = new Map(clients.map((c) => [c.id, c.groupe_id]));
  const mot = f.q.trim().toLowerCase();
  const liste = tous
    .filter(
      (p) =>
        !f.client ||
        (f.client.startsWith("g:")
          ? groupeDe.get(p.client_id) === f.client.slice(2)
          : p.client_id === f.client),
    )
    .filter(
      (p) =>
        !periode.depuis ||
        (p.date >= periode.depuis && p.date <= periode.jusqua),
    )
    .filter((p) => !f.mode || p.mode === f.mode)
    .filter(
      (p) => !f.cheque || (p.mode === "cheque" && p.cheque_statut === f.cheque),
    )
    .filter(
      (p) =>
        !mot ||
        [p.facture_numero, p.client_nom, p.cheque_numero].some((x) =>
          (x ?? "").toLowerCase().includes(mot),
        ),
    );
  const somme = (l: PaiementJournal[]) => l.reduce((s, p) => s + p.montant, 0);
  const encaisses = liste.filter((p) => p.cheque_statut !== "rejete");
  const recus = liste.filter(
    (p) => p.mode === "cheque" && p.cheque_statut === "recu",
  );
  const deposes = liste.filter(
    (p) => p.mode === "cheque" && p.cheque_statut === "depose",
  );
  const rejetes = liste.filter((p) => p.cheque_statut === "rejete");
  const filtre = !!(f.q || f.client || f.mode || f.cheque || periode.cle);
  const adresse = (o: Partial<typeof f> = {}) => {
    const u = new URLSearchParams();
    for (const [k, x] of Object.entries({ ...f, ...o })) if (x) u.set(k, x);
    for (const [k, x] of paramsPeriode(periode)) u.set(k, x);
    const s = u.toString();
    return s ? `/factures/paiements?${s}` : "/factures/paiements";
  };
  const nomClient = f.client.startsWith("g:")
    ? `Groupe ${groupes.find((g) => g.id === f.client.slice(2))?.nom ?? ""}`
    : (clients.find((c) => c.id === f.client)?.nom ?? "Tous");
  const statut = (p: PaiementJournal) =>
    p.mode !== "cheque"
      ? "Encaissé"
      : (STATUTS.find(([k]) => k === p.cheque_statut)?.[1] ?? "Reçu");

  return (
    <>
      <Entete
        retour={{ href: "/factures", label: "Factures" }}
        titre="Paiements et chèques"
        sous={
          filtre
            ? `Filtré${periode.cle ? ` : ${periode.label.toLowerCase()}` : ""}.`
            : `${tous.length} paiement${tous.length > 1 ? "s" : ""} enregistré${tous.length > 1 ? "s" : ""}`
        }
        actions={
          <>
            <a
              href={adresse().replace(
                "/factures/paiements",
                "/factures/paiements/export",
              )}
              className={classeBouton()}
            >
              <Icone nom="telecharger" />
              Exporter (Excel)
            </a>
            <a
              href={avecPdf(
                adresse().replace(
                  "/factures/paiements",
                  "/factures/paiements/export",
                ),
              )}
              target="_blank"
              rel="noreferrer"
              className={classeBouton()}
            >
              <Icone nom="telecharger" />
              Exporter (PDF)
            </a>
          </>
        }
      />
      <div className="barre-filtres">
        <form
          role="search"
          className="recherche controle"
          action="/factures/paiements"
        >
          {[...new URL(adresse({ q: "" }), "http://x").searchParams].map(
            ([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ),
          )}
          <Icone nom="recherche" />
          <input
            type="search"
            name="q"
            defaultValue={f.q}
            aria-label="Rechercher un paiement"
            placeholder="Facture, client, n° de chèque"
          />
        </form>
        <MenuFiltre
          label="Client"
          valeur={f.client ? nomClient : "Tous"}
          actif={!!f.client}
          choix={[
            { label: "Tous", href: adresse({ client: "" }), on: !f.client },
            ...groupes.map((g, i) => ({
              label: `Groupe ${g.nom}`,
              href: adresse({ client: `g:${g.id}` }),
              on: f.client === `g:${g.id}`,
              groupe: i === 0 ? "Groupes" : undefined,
            })),
            ...clients.map((c, i) => ({
              label: c.nom,
              href: adresse({ client: c.id }),
              on: f.client === c.id,
              groupe: i === 0 ? "Clients" : undefined,
            })),
          ]}
        />
        <MenuFiltre
          label="Mode"
          valeur={MODES.find(([k]) => k === f.mode)?.[1] ?? "Tous"}
          actif={!!f.mode}
          choix={[
            { label: "Tous", href: adresse({ mode: "" }), on: !f.mode },
            ...MODES.map(([k, l]) => ({
              label: l,
              href: adresse({ mode: k }),
              on: f.mode === k,
            })),
          ]}
        />
        <MenuFiltre
          label="Chèque"
          valeur={STATUTS.find(([k]) => k === f.cheque)?.[1] ?? "Tous"}
          actif={!!f.cheque}
          choix={[
            { label: "Tous", href: adresse({ cheque: "" }), on: !f.cheque },
            ...STATUTS.map(([k, l]) => ({
              label: l,
              href: adresse({ cheque: k }),
              on: f.cheque === k,
            })),
          ]}
        />
        {filtre && (
          <Link href="/factures/paiements" className="lien-effacer">
            Effacer
          </Link>
        )}
        <ChoixDates
          chemin="/factures/paiements"
          autres={new URL(adresse(), "http://x").searchParams.toString()}
          cle={periode.cle}
          du={periode.depuis}
          au={periode.jusqua}
          jour={jour}
        />
      </div>
      <Tuiles
        chiffres={[
          {
            label: "Encaissé",
            valeur: da(somme(encaisses)),
            note: `${encaisses.length} paiement${encaisses.length > 1 ? "s" : ""}`,
          },
          {
            label: "Chèques reçus",
            valeur: da(somme(recus)),
            note: "à déposer",
          },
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
            ...(rejetes.length
              ? { ton: "alerte" as const, icone: "alerte" as const }
              : {}),
          },
        ]}
      />
      {liste.length === 0 ? (
        <p className="sous">Aucun paiement ne correspond.</p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 820 }}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Facture</th>
                <th scope="col">Client</th>
                <th scope="col">Mode</th>
                <th scope="col" className="num">
                  Montant
                </th>
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((p) => (
                <tr key={p.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{dateFr(p.date)}</td>
                  <td>
                    <Link href={`/factures/${p.facture_id}`} className="numero">
                      {p.facture_numero}
                    </Link>
                  </td>
                  <td className="fort">{p.client_nom}</td>
                  <td>
                    {p.mode === "cheque"
                      ? `Chèque${p.cheque_numero ? ` n° ${p.cheque_numero}` : ""}`
                      : (MODES.find(([k]) => k === p.mode)?.[1] ?? p.mode)}
                  </td>
                  <td className="num fort">{da(p.montant)}</td>
                  <td>
                    {p.cheque_statut === "rejete" ? (
                      <Pastille genre="alerte" icone="croix">
                        {statut(p)}
                      </Pastille>
                    ) : p.mode === "cheque" &&
                      p.cheque_statut !== "encaisse" ? (
                      <Pastille genre="attention" icone="horloge">
                        {statut(p)}
                      </Pastille>
                    ) : (
                      <Pastille genre="ok" icone="coche">
                        {statut(p)}
                      </Pastille>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
