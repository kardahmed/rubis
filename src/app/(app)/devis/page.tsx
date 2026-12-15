import type { Metadata } from "next";
import Link from "next/link";
import { ChoixDates } from "@/components/ChoixDates";
import { MenuFiltre } from "@/components/MenuFiltre";
import { PastilleDevis } from "@/components/pastilles";
import {
  Entete,
  Icone,
  LienBouton,
  Tuiles,
  classeBouton,
} from "@/components/ui";
import { dateFr } from "@/lib/calculs";
import { lireDevisFiltres } from "@/lib/filtres-devis";
import { da } from "@/lib/format";
import type { StatutDevis } from "@/lib/types";
import { avecPdf } from "@/lib/pdf-liste-lien";

export const metadata: Metadata = { title: "Devis" };

const ETATS: [string, string, StatutDevis | null][] = [
  ["", "Tous", null],
  ["brouillon", "Brouillons", "brouillon"],
  ["envoye", "Envoyés", "envoye"],
  ["negociation", "En négociation", "negociation"],
  ["accepte", "Acceptés", "accepte"],
  ["refuse", "Refusés", "refuse"],
];
const PAGE = 20;
const un = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? "";

export default async function ListeDevis({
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
    service: un(sp.service),
    periode: un(sp.periode),
    du: un(sp.du),
    au: un(sp.au),
  };
  const tout = un(sp.tout) === "1";
  const {
    jour,
    tous,
    liste: filtres,
    totaux,
    periode,
    clients,
    groupes,
    services,
    activitesCarte,
    adresse,
    client,
  } = await lireDevisFiltres(p);
  const recherche = p.q;
  const etat = p.etat;
  const affiches = tout ? filtres : filtres.slice(0, PAGE);
  const annee = jour.slice(0, 4);
  const cetteAnnee = tous.filter((d) => d.date.startsWith(annee)).length;
  const filtre = !!(
    p.client ||
    p.etat ||
    p.activite ||
    p.service ||
    p.q ||
    periode.cle
  );
  const lien = (e: string, extra = "") => {
    const base = adresse({ etat: e });
    return extra
      ? `${base}${base.includes("?") ? "&" : "?"}${extra.replace(/^&/, "")}`
      : base;
  };
  const nomClient = client.startsWith("g:")
    ? `Groupe ${groupes.find((g) => g.id === client.slice(2))?.nom ?? ""}`
    : (clients.find((c) => c.id === client)?.nom ?? "Tous");
  const nomService = services.find((s) => s.id === p.service)?.nom ?? "Tous";
  const enCours = [
    periode.cle ? periode.label.toLowerCase() : "",
    p.client ? nomClient : "",
    p.etat ? ETATS.find(([c]) => c === p.etat)?.[1].toLowerCase() : "",
    p.activite ? `activité ${p.activite}` : "",
    p.service ? nomService : "",
  ]
    .filter(Boolean)
    .join(", ");
  const pct = (n: number) =>
    totaux.total ? ` · ${Math.round((n / totaux.total) * 100)} %` : "";

  return (
    <>
      <Entete
        titre="Devis"
        sous={
          tous.length
            ? filtre
              ? `Filtré : ${enCours || `« ${p.q} »`}.`
              : `${cetteAnnee} devis en ${annee}`
            : "Aucun devis pour l’instant"
        }
        actions={
          <>
            <a href={adresse({}, "/devis/export")} className={classeBouton()}>
              <Icone nom="telecharger" />
              Exporter (Excel)
            </a>
            <a
              href={avecPdf(adresse({}, "/devis/export"))}
              target="_blank"
              rel="noreferrer"
              className={classeBouton()}
            >
              <Icone nom="telecharger" />
              Exporter (PDF)
            </a>
            <LienBouton href="/devis/nouveau" genre="principal" icone="plus">
              Nouveau devis
            </LienBouton>
          </>
        }
      />
      {tous.length === 0 ? (
        <div className="bloc vide">
          <p>
            Prépare ton premier devis à partir de ton catalogue de services.
          </p>
          <LienBouton href="/devis/nouveau" icone="plus">
            Nouveau devis
          </LienBouton>
        </div>
      ) : (
        <>
          <div className="barre-filtres">
            <form role="search" className="recherche controle" action="/devis">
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
                aria-label="Rechercher un devis ou un client"
                placeholder="Devis ou client"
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
                  ? `${l} (${tous.filter((d) => d.statut === c).length})`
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
              label="Service"
              valeur={nomService}
              actif={!!p.service}
              choix={[
                {
                  label: "Tous",
                  href: adresse({ service: "" }),
                  on: !p.service,
                },
                ...services.map((s) => ({
                  label: `${s.code ? `${s.code} · ` : ""}${s.nom}`,
                  href: adresse({ service: s.id }),
                  on: p.service === s.id,
                })),
              ]}
            />
            {filtre && (
              <Link href="/devis" className="lien-effacer">
                Effacer
              </Link>
            )}
            <ChoixDates
              chemin="/devis"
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
                label: "Devis",
                valeur: da(totaux.total),
                note: `${totaux.nb} devis`,
              },
              {
                label: "Acceptés",
                valeur: da(totaux.acceptes),
                note: `${totaux.nbAcceptes} devis${pct(totaux.acceptes)}`,
              },
              {
                label: "En attente",
                valeur: da(totaux.attente),
                note: `${totaux.nbAttente} envoyé${totaux.nbAttente > 1 ? "s" : ""} ou en négociation`,
              },
              {
                label: "Refusés",
                valeur: da(totaux.refuses),
                note: totaux.nbRefuses ? `${totaux.nbRefuses} devis` : "aucun",
              },
            ]}
          />
          {filtres.length === 0 ? (
            <p className="sous">Aucun devis ne correspond.</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th scope="col">N°</th>
                    <th scope="col">Client</th>
                    <th scope="col">Date</th>
                    <th scope="col" className="num">
                      Montant
                    </th>
                    <th scope="col">État</th>
                    <th scope="col">Facture</th>
                  </tr>
                </thead>
                <tbody>
                  {affiches.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <Link href={`/devis/${d.id}`} className="numero">
                          {d.numero}
                        </Link>
                      </td>
                      <td className="fort">{d.client_nom}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{dateFr(d.date)}</td>
                      <td className="num">{da(d.total)}</td>
                      <td>
                        <PastilleDevis statut={d.statut} />
                      </td>
                      <td>
                        {(d.nb_factures ?? 0) > 1 ? (
                          <Link href={`/devis/${d.id}`} className="numero">
                            {d.nb_validees ?? 0} sur {d.nb_factures} validées
                          </Link>
                        ) : d.facture_id ? (
                          <Link
                            href={`/factures/${d.facture_id}`}
                            className="numero"
                          >
                            {d.facture_numero ?? "Brouillon"}
                          </Link>
                        ) : d.statut === "accepte" ? (
                          <Link
                            href={`/devis/${d.id}/facturer`}
                            className={classeBouton("action", "bas")}
                          >
                            Facturer ce devis
                          </Link>
                        ) : (
                          <span className="sous">
                            {d.statut === "refuse" ? "Aucune" : "Pas encore"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filtres.length > 0 && (
            <div className="suite">
              <div>
                {affiches.length} devis affiché{affiches.length > 1 ? "s" : ""}{" "}
                sur {filtres.length}
              </div>
              {!tout && filtres.length > PAGE && (
                <Link
                  href={lien(etat, `${etat || recherche ? "&" : ""}tout=1`)}
                  className="lien-action"
                >
                  Afficher les plus anciens
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
