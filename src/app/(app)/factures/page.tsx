import type { Metadata } from "next";
import Link from "next/link";
import { TableFactures } from "@/components/TableFactures";
import { ChoixDates } from "@/components/ChoixDates";
import { MenuFiltre } from "@/components/MenuFiltre";
import {
  Entete,
  Icone,
  LienBouton,
  Tuiles,
  classeBouton,
} from "@/components/ui";
import { type EtatFacture } from "@/lib/calculs";
import { MODES, lireFacturesFiltrees } from "@/lib/filtres-factures";
import { da } from "@/lib/format";
import { avecPdf } from "@/lib/pdf-liste-lien";

export const metadata: Metadata = { title: "Factures" };

const ETATS: [string, string, EtatFacture | null][] = [
  ["", "Toutes", null],
  ["brouillon", "Brouillons", "brouillon"],
  ["nonpayee", "Non payées", "nonpayee"],
  ["partielle", "Partielles", "partielle"],
  ["retard", "En retard", "retard"],
  ["payee", "Payées", "payee"],
];
const PAGE = 20;
const un = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? "";
const pluriel = (n: number) => `${n} facture${n > 1 ? "s" : ""}`;
// « 4 factures et 2 brouillons affichés »
const affiches = (liste: { etat: EtatFacture }[]) => {
  const b = liste.filter((f) => f.etat === "brouillon").length;
  const n = liste.length - b;
  if (!b) return `${pluriel(n)} affichée${n > 1 ? "s" : ""}`;
  const brouillons = `${b} brouillon${b > 1 ? "s" : ""}`;
  return n
    ? `${pluriel(n)} et ${brouillons} affichés`
    : `${brouillons} affiché${b > 1 ? "s" : ""}`;
};

export default async function Factures({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const p = {
    q: un(sp.q),
    client: un(sp.client),
    etat: un(sp.etat),
    activite: un(sp.activite),
    mode: un(sp.mode),
    periode: un(sp.periode),
    du: un(sp.du),
    au: un(sp.au),
  };
  const tout = un(sp.tout) === "1";
  const {
    jour,
    liste,
    toutes,
    totaux,
    periode,
    clients,
    groupes,
    activitesCarte,
    adresse,
    client,
  } = await lireFacturesFiltrees(p);
  const annee = jour.slice(0, 4);
  const filtres = liste;
  const affichees = tout ? filtres : filtres.slice(0, PAGE);
  const recherche = p.q;
  const etat = p.etat;
  const brouillons = toutes.filter((f) => f.etat === "brouillon");
  const filtre = !!(
    p.client ||
    p.etat ||
    p.activite ||
    p.mode ||
    p.q ||
    periode.cle
  );
  const lien = (e: string, extra = "") =>
    adresse({ etat: e }) +
    (extra
      ? (adresse({ etat: e }).includes("?") ? "&" : "?") +
        extra.replace(/^&/, "")
      : "");
  const nomClient = client.startsWith("g:")
    ? `Groupe ${groupes.find((g) => g.id === client.slice(2))?.nom ?? ""}`
    : (clients.find((c) => c.id === client)?.nom ?? "Tous");
  const enCours = [
    periode.cle ? periode.label.toLowerCase() : "",
    p.client ? nomClient : "",
    p.etat ? ETATS.find(([c]) => c === p.etat)?.[1].toLowerCase() : "",
    p.activite ? `activité ${p.activite}` : "",
    p.mode ? MODES.find(([m]) => m === p.mode)?.[1].toLowerCase() : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <Entete
        titre="Factures"
        sous={
          toutes.length
            ? filtre
              ? `Filtré : ${enCours || `« ${p.q} »`}.`
              : `${pluriel(toutes.filter((f) => f.etat !== "brouillon" && f.date.startsWith(annee)).length)} en ${annee}${brouillons.length ? `, ${brouillons.length} brouillon${brouillons.length > 1 ? "s" : ""}` : ""}`
            : "Aucune facture pour l’instant"
        }
        actions={
          <>
            <a
              href={adresse({}, "/factures/export")}
              className={classeBouton()}
            >
              <Icone nom="telecharger" />
              Exporter (Excel)
            </a>
            <a
              href={avecPdf(adresse({}, "/factures/export"))}
              target="_blank"
              rel="noreferrer"
              className={classeBouton()}
            >
              <Icone nom="telecharger" />
              Exporter (PDF)
            </a>
            <LienBouton href="/factures/paiements" icone="banque">
              Paiements et chèques
            </LienBouton>
            <LienBouton href="/factures/releve" icone="televerser">
              Importer un relevé
            </LienBouton>
            <LienBouton
              href="/factures/nouvelle"
              genre="principal"
              icone="plus"
            >
              Nouvelle facture
            </LienBouton>
          </>
        }
      />
      {toutes.length === 0 ? (
        <div className="bloc vide">
          <p>
            Crée ta première facture, directement ou à partir d’un devis
            accepté.
          </p>
          <LienBouton href="/factures/nouvelle" icone="plus">
            Nouvelle facture
          </LienBouton>
        </div>
      ) : (
        <>
          <div className="barre-filtres">
            <form
              role="search"
              className="recherche controle"
              action="/factures"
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
                defaultValue={recherche}
                aria-label="Rechercher une facture ou un client"
                placeholder="Facture ou client"
              />
            </form>
            <MenuFiltre
              label="Client"
              valeur={p.client ? nomClient : "Tous"}
              actif={!!p.client}
              choix={[
                { label: "Tous", href: adresse({ client: "" }), on: !p.client },
                ...groupes.map((g, i) => ({
                  label: `Groupe ${g.nom}`,
                  href: adresse({ client: `g:${g.id}` }),
                  on: client === `g:${g.id}`,
                  groupe: i === 0 ? "Groupes" : undefined,
                })),
                ...clients.map((c, i) => ({
                  label: c.nom,
                  href: adresse({ client: c.id }),
                  on: client === c.id,
                  groupe: i === 0 ? "Clients" : undefined,
                })),
              ]}
            />
            <MenuFiltre
              label="État"
              valeur={ETATS.find(([c]) => c === etat)?.[1] ?? "Tous"}
              actif={!!etat}
              choix={ETATS.map(([c, l]) => ({
                label: c
                  ? `${l} (${toutes.filter((f) => f.etat === c).length})`
                  : "Tous",
                href: adresse({ etat: c }),
                on: etat === c,
              }))}
            />
            <MenuFiltre
              label="Activité"
              valeur={p.activite || "Toutes"}
              actif={!!p.activite}
              choix={[
                {
                  label: "Toutes",
                  href: adresse({ activite: "" }),
                  on: !p.activite,
                },
                ...activitesCarte.map((a) => ({
                  label: `${a.code} · ${a.nom}`,
                  href: adresse({ activite: a.code }),
                  on: p.activite === a.code,
                })),
              ]}
            />
            <MenuFiltre
              label="Paiement"
              valeur={MODES.find(([m]) => m === p.mode)?.[1] ?? "Tous"}
              actif={!!p.mode}
              choix={[
                { label: "Tous", href: adresse({ mode: "" }), on: !p.mode },
                ...MODES.map(([m, l]) => ({
                  label: l,
                  href: adresse({ mode: m }),
                  on: p.mode === m,
                })),
              ]}
            />
            {filtre && (
              <Link href="/factures" className="lien-effacer">
                Effacer
              </Link>
            )}
            <ChoixDates
              chemin="/factures"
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
                label: "Facturé",
                valeur: da(totaux.facture),
                note: `${pluriel(totaux.nb)}${brouillons.length ? ", brouillons non comptés" : ""}`,
              },
              {
                label: "Encaissé",
                valeur: da(totaux.encaisse),
                note: totaux.facture
                  ? `${Math.round((totaux.encaisse / totaux.facture) * 100)} %`
                  : "—",
              },
              {
                label: "Reste à payer",
                valeur: da(totaux.reste),
                note: pluriel(totaux.nbOuvertes),
              },
              {
                label: "En retard",
                valeur: da(totaux.retard),
                note: totaux.nbRetard ? pluriel(totaux.nbRetard) : "aucune",
                ...(totaux.nbRetard
                  ? { ton: "alerte" as const, icone: "alerte" as const }
                  : {}),
              },
            ]}
          />
          {filtres.length === 0 ? (
            <p className="sous">Aucune facture ne correspond.</p>
          ) : (
            <TableFactures
              key={`${etat}|${recherche}|${tout}`}
              lignes={affichees.map((f) => ({
                id: f.id,
                numero: f.numero,
                etat: f.etat,
                retard: f.retard,
                devis_numero: f.devis_numero,
                tranche: f.tranche,
                tranches: f.tranches,
                client_nom: f.client_nom,
                date: f.date,
                echeance: f.echeance,
                total: f.total,
                paye: f.paye,
                reste: f.reste,
              }))}
            />
          )}
          {filtres.length > 0 && (
            <div className="suite">
              <div>
                {affiches(affichees)} sur {filtres.length}
              </div>
              {!tout && filtres.length > PAGE && (
                <Link
                  href={lien(etat, `${etat || recherche ? "&" : ""}tout=1`)}
                  className="lien-action"
                >
                  Afficher les plus anciennes
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
