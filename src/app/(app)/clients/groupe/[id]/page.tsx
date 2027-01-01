import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccesEtTracking } from "@/components/AccesClients";
import { CadreVueClient } from "@/components/CadreVueClient";
import { EspaceClient } from "@/components/EspaceClient";
import { Pastille, PastilleFacture } from "@/components/pastilles";
import { PlanningGroupe } from "@/components/PlanningGroupe";
import { Entete, LienBouton, Tuiles, Icone } from "@/components/ui";
import { ETATS_BUDGET, nomBudget } from "@/lib/budgets";
import { aujourdhui, dateFr, etatFacture } from "@/lib/calculs";
import {
  estIdentifiant,
  lireEspace,
  lireGroupe,
  listerBudgets,
  listerClientsDuGroupe,
  listerFactures,
} from "@/lib/donnees";
import {
  lienBudgetAOuvrir,
  listerBudgetsAOuvrir,
  restesDesBudgets,
} from "@/lib/donnees-budgets-ads";
import { ficheAcces } from "@/lib/donnees-acces";
import { origineSite } from "@/lib/donnees-drive";
import { listerProjetsPlanning } from "@/lib/donnees-missions";
import { da, taux, usd } from "@/lib/format";

export const metadata: Metadata = { title: "Groupe" };

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

// Tout le travail est au nom du groupe (demandé le 01/01/2027) : ses projets, leur stratégie, leur planning et ses accès.
// Ses sociétés portent seulement les devis et les factures, pour le fisc.
// Fiche d'un groupe : les totaux de toutes ses sociétés, puis leurs factures ensemble.
// Chaque facture reste au nom de sa société ; le groupe sert à retrouver et à totaliser.
// Onglet Budget Ads (audit du 30/12/2026) : la vision du groupe d'abord (vrai budget, dépensé, reste à dépenser, budget client
// restant, sur les budgets ouverts), puis par société, puis chaque budget avec les factures qui le paient.
// Onglet Planning (maquettes validées le 31/12/2026) : tout ce qui se passe sur les projets de ses sociétés.
export default async function FicheGroupe({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!estIdentifiant(id)) notFound();
  const [groupe, societes] = await Promise.all([
    lireGroupe(id),
    listerClientsDuGroupe(id),
  ]);
  if (!groupe) notFound();
  const onglet =
    sp.onglet === "ads" ||
    sp.onglet === "factures" ||
    sp.onglet === "acces" ||
    sp.onglet === "espace" ||
    sp.onglet === "vue"
      ? sp.onglet
      : "planning";
  const brutes =
    onglet !== "factures" && onglet !== "ads"
      ? []
      : await listerFactures({ clientIds: societes.map((s) => s.id) });
  const projets =
    onglet === "planning" ? await listerProjetsPlanning(societes) : [];
  const budgets =
    onglet === "ads"
      ? (await Promise.all(societes.map((s) => listerBudgets(s.id)))).flat()
      : [];
  const [restes, aOuvrir] =
    onglet === "ads"
      ? await Promise.all([
          restesDesBudgets(budgets),
          listerBudgetsAOuvrir(societes.map((s) => s.id)),
        ])
      : [new Map(), []];

  // Ses accès : un seul lien pour tout le groupe, porté par une de ses sociétés.
  // Son espace client aussi : un seul pour le groupe (21/12/2026), ouvert depuis l'une ou l'autre.
  const fiche = societes[0] ? await ficheAcces(societes[0].id) : null;
  const espace =
    onglet === "espace" && fiche ? await lireEspace(fiche.client.id) : null;
  const avecEspace = Boolean(fiche && fiche.client.acces !== false);
  const jour = aujourdhui();
  const annee = jour.slice(0, 4);
  const factures = brutes.map((f) => ({ ...f, ...etatFacture(f, jour) }));
  const deLAnnee = factures.filter((f) => f.date.startsWith(annee));
  const ouvertes = factures.filter((f) => f.reste > 0);
  const total = (l: { total: number }[]) => l.reduce((a, f) => a + f.total, 0);
  const paye = (l: { paye: number }[]) => l.reduce((a, f) => a + f.paye, 0);
  const reste = (l: { reste: number }[]) =>
    l.reduce((a, f) => a + Math.max(f.reste, 0), 0);

  // Les budgets Ads : ceux qui vivent (ouverts) font les totaux ; les terminés restent dans la liste, avec leurs chiffres.
  const cents = (n: number) => Math.round(n * 100) / 100;
  const suivis = budgets
    .filter((b) => restes.has(b.id))
    .sort(
      (a, b) =>
        Number(b.etat === "ouvert") - Number(a.etat === "ouvert") ||
        b.date.localeCompare(a.date),
    );
  const ouverts = suivis.filter((b) => b.etat === "ouvert");
  const somme = (
    liste: typeof suivis,
    cle:
      | "dollars"
      | "depense"
      | "aDepenser"
      | "aRepartir"
      | "consomme"
      | "restant",
  ) => liste.reduce((t, b) => t + (restes.get(b.id)?.[cle] ?? 0), 0);
  const nomSociete = new Map(societes.map((s) => [s.id, s.nom]));
  // Les factures qui paient un budget payé d'avance : sa facture et les autres factures de son devis.
  const payePar = (b: (typeof suivis)[number]) => {
    const sienne = factures.find((f) => f.id === b.facture_id);
    const meme = sienne?.devis_id
      ? factures.filter((f) => f.devis_id === sienne.devis_id)
      : sienne
        ? [sienne]
        : [];
    return meme
      .sort((x, y) => (x.numero ?? "").localeCompare(y.numero ?? "", "fr"))
      .map((f) => `${f.numero} (${f.client_nom})`);
  };

  return (
    <>
      <Entete
        retour={{ href: "/clients", label: "Clients" }}
        titre={groupe.nom}
        sous={pluriel(societes.length, "société")}
        actions={
          <>
            <LienBouton href={`/groupes/${groupe.id}/renommer`} icone="crayon">
              Renommer le groupe
            </LienBouton>
            <LienBouton
              href={`/clients/nouveau?groupe=${groupe.id}`}
              genre="principal"
              icone="plus"
            >
              Ajouter une société
            </LienBouton>
          </>
        }
      />
      <nav
        className="onglets controle"
        aria-label="Fiche du groupe"
        style={{ alignSelf: "flex-start" }}
      >
        <Link
          href={`/clients/groupe/${groupe.id}`}
          aria-current={onglet === "planning" ? "true" : undefined}
        >
          Projets et planning
        </Link>
        <Link
          href={`/clients/groupe/${groupe.id}?onglet=acces`}
          aria-current={onglet === "acces" ? "true" : undefined}
        >
          Accès et tracking
        </Link>
        {avecEspace && (
          <>
            <Link
              href={`/clients/groupe/${groupe.id}?onglet=espace`}
              aria-current={onglet === "espace" ? "true" : undefined}
            >
              Espace client
            </Link>
            <Link
              href={`/clients/groupe/${groupe.id}?onglet=vue`}
              aria-current={onglet === "vue" ? "true" : undefined}
            >
              Vue client
            </Link>
          </>
        )}
        <Link
          href={`/clients/groupe/${groupe.id}?onglet=ads`}
          aria-current={onglet === "ads" ? "true" : undefined}
        >
          Budget Ads
        </Link>
        <Link
          href={`/clients/groupe/${groupe.id}?onglet=factures`}
          aria-current={onglet === "factures" ? "true" : undefined}
        >
          Factures et sociétés
        </Link>
      </nav>
      {onglet === "planning" && (
        <PlanningGroupe
          groupeId={groupe.id}
          projets={projets}
          sp={sp}
          jour={jour}
        />
      )}
      {onglet === "acces" && fiche && (
        <AccesEtTracking
          client={{
            ...fiche.client,
            nom: fiche.nom,
            contact: fiche.contact,
            telephone: fiche.telephone,
            email: fiche.email,
          }}
          origine={await origineSite()}
        />
      )}
      {onglet === "espace" && fiche && avecEspace && (
        <EspaceClient
          client={fiche.client}
          espace={espace}
          acces={[]}
          invitationSeule
        />
      )}
      {onglet === "vue" && fiche && avecEspace && (
        // « cadre » : une rubrique de son espace à ouvrir dans la vue (le bouton « Vue client » d'un projet).
        <CadreVueClient
          src={`/apercu/${fiche.client.id}/${typeof sp.cadre === "string" && /^projets(\/[0-9a-f-]{36})?$/i.test(sp.cadre) ? sp.cadre : "ads"}`}
          titre={`Espace de ${groupe.nom}`}
        />
      )}
      {onglet === "ads" && (
        <>
          <Tuiles
            chiffres={[
              {
                label: "Vrai budget pub",
                valeur: usd(cents(somme(ouverts, "dollars"))),
                note: ouverts.length
                  ? pluriel(ouverts.length, "budget ouvert")
                  : "Aucun budget ouvert",
              },
              {
                label: "Dépensé",
                valeur: usd(cents(somme(ouverts, "depense"))),
                note: "Sur les budgets ouverts",
              },
              {
                label: "Reste à dépenser",
                valeur: usd(cents(somme(ouverts, "aDepenser"))),
                note: `${usd(cents(somme(ouverts, "aRepartir")))} pas encore répartis`,
              },
              {
                label: "Budget client restant",
                valeur: da(somme(ouverts, "restant")),
                note: `${da(somme(ouverts, "consomme"))} consommés`,
              },
            ]}
          />
          {aOuvrir.map((a) => (
            <div
              key={a.facture_id}
              className="remarque attention ligne entre"
              style={{ flexWrap: "wrap", gap: 12 }}
            >
              <span className="ligne" style={{ gap: 8 }}>
                <Icone nom="alerte" taille={16} />
                <span>
                  Budget ads à ouvrir chez {a.client_nom} :{" "}
                  {a.factures.join(" et ")}, devis {a.devis_numero},{" "}
                  {da(a.budget)}
                  {a.commission_pct !== null
                    ? ` + commission ${taux(a.commission_pct)} %`
                    : ""}
                </span>
              </span>
              <LienBouton
                href={lienBudgetAOuvrir(a)}
                genre="principal"
                icone="plus"
              >
                Ouvrir le budget
              </LienBouton>
            </div>
          ))}
          <section className="pile">
            <h2>Par société</h2>
            <div className="tableau bloc">
              <table style={{ minWidth: 860 }}>
                <thead>
                  <tr>
                    <th scope="col">Société</th>
                    <th scope="col" className="num">
                      Vrai budget pub
                    </th>
                    <th scope="col" className="num">
                      Dépensé
                    </th>
                    <th scope="col" className="num">
                      Reste à dépenser
                    </th>
                    <th scope="col" className="num">
                      Consommé
                    </th>
                    <th scope="col" className="num">
                      Budget client restant
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {societes.map((s) => {
                    const siens = ouverts.filter((b) => b.client_id === s.id);
                    return (
                      <tr key={s.id}>
                        <td>
                          <Link href={`/clients/${s.id}`} className="fort">
                            {s.nom}
                          </Link>
                        </td>
                        <td className="num">
                          {siens.length ? (
                            usd(cents(somme(siens, "dollars")))
                          ) : (
                            <span className="sous">—</span>
                          )}
                        </td>
                        <td className="num">
                          {siens.length ? (
                            usd(cents(somme(siens, "depense")))
                          ) : (
                            <span className="sous">—</span>
                          )}
                        </td>
                        <td className="num fort">
                          {siens.length ? (
                            usd(cents(somme(siens, "aDepenser")))
                          ) : (
                            <span className="sous">—</span>
                          )}
                        </td>
                        <td className="num">
                          {siens.length ? (
                            da(somme(siens, "consomme"))
                          ) : (
                            <span className="sous">—</span>
                          )}
                        </td>
                        <td className="num fort">
                          {siens.length ? (
                            da(somme(siens, "restant"))
                          ) : (
                            <span className="sous">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <section className="pile">
            <h2>Par budget</h2>
            {suivis.length === 0 ? (
              <p className="sous">Aucun budget Ads ouvert pour ce groupe.</p>
            ) : (
              <div className="tableau bloc pj-defile">
                <table style={{ minWidth: 1040 }}>
                  <thead>
                    <tr>
                      <th scope="col">Budget</th>
                      <th scope="col">Payé par</th>
                      <th scope="col">État</th>
                      <th scope="col" className="num">
                        Vrai budget pub
                      </th>
                      <th scope="col" className="num">
                        Dépensé
                      </th>
                      <th scope="col" className="num">
                        Reste à dépenser
                      </th>
                      <th scope="col" className="num">
                        Reste à répartir
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {suivis.map((b) => {
                      const r = restes.get(b.id);
                      const par = payePar(b);
                      return (
                        <tr key={b.id}>
                          <td>
                            <div className="deux-lignes">
                              <Link
                                href={`/clients/${b.client_id}/budgets/${b.id}`}
                                className="fort"
                              >
                                {nomBudget(b)}
                              </Link>
                              <span className="petit">
                                {nomSociete.get(b.client_id)}
                              </span>
                            </div>
                          </td>
                          <td>
                            {par.length ? (
                              par.join(", ")
                            ) : (
                              <span className="sous">—</span>
                            )}
                          </td>
                          <td>
                            <Pastille
                              genre={b.etat === "ouvert" ? "ok" : "discret"}
                              icone="coche"
                            >
                              {ETATS_BUDGET[b.etat]}
                            </Pastille>
                          </td>
                          <td className="num">{usd(r?.dollars ?? 0)}</td>
                          <td className="num">{usd(r?.depense ?? 0)}</td>
                          <td className="num fort">{usd(r?.aDepenser ?? 0)}</td>
                          <td className="num">{usd(r?.aRepartir ?? 0)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
      {onglet === "factures" && (
        <>
          <Tuiles
            chiffres={[
              {
                label: `Facturé en ${annee}`,
                valeur: da(total(deLAnnee)),
                note: deLAnnee.length
                  ? pluriel(deLAnnee.length, "facture")
                  : "Aucune facture cette année",
              },
              {
                label: "Encaissé",
                valeur: da(paye(factures)),
                note: "Toutes années confondues",
              },
              {
                label: "Reste à payer",
                valeur: da(reste(factures)),
                note: ouvertes.length
                  ? `${pluriel(ouvertes.length, "facture")} en attente`
                  : "Rien en attente",
              },
            ]}
          />

          <section className="pile">
            <h2>Sociétés</h2>
            <div className="tableau bloc">
              <table style={{ minWidth: 720 }}>
                <thead>
                  <tr>
                    <th scope="col">Société</th>
                    <th scope="col">Registre du commerce</th>
                    <th scope="col" className="num">
                      Facturé
                    </th>
                    <th scope="col" className="num">
                      Encaissé
                    </th>
                    <th scope="col" className="num">
                      Reste à payer
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {societes.map((s) => {
                    const siennes = factures.filter(
                      (f) => f.client_id === s.id,
                    );
                    return (
                      <tr key={s.id}>
                        <td>
                          <Link href={`/clients/${s.id}`} className="fort">
                            {s.nom}
                          </Link>
                        </td>
                        <td>
                          {s.rc || <span className="sous">Non renseigné</span>}
                        </td>
                        <td className="num">{da(total(siennes))}</td>
                        <td className="num">{da(paye(siennes))}</td>
                        <td
                          className={reste(siennes) ? "num fort" : "num sous"}
                        >
                          {da(reste(siennes))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="pile">
            <h2>Factures du groupe</h2>
            {factures.length === 0 ? (
              <p className="sous">Aucune facture validée pour ce groupe.</p>
            ) : (
              <div className="tableau bloc">
                <table style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th scope="col">N°</th>
                      <th scope="col">Société</th>
                      <th scope="col">Date</th>
                      <th scope="col" className="num">
                        Montant
                      </th>
                      <th scope="col">État</th>
                    </tr>
                  </thead>
                  <tbody>
                    {factures.map((f) => (
                      <tr key={f.id}>
                        <td>
                          <Link href={`/factures/${f.id}`} className="numero">
                            {f.numero}
                          </Link>
                        </td>
                        <td>{f.client_nom}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {dateFr(f.date)}
                        </td>
                        <td className="num">{da(f.total)}</td>
                        <td>
                          <PastilleFacture etat={f.etat} retard={f.retard} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="remarque">
              <Icone nom="info" taille={16} />
              <span>
                Chaque facture reste au nom de sa société. Le groupe sert à
                retrouver et à totaliser.
              </span>
            </p>
          </section>
        </>
      )}
    </>
  );
}
