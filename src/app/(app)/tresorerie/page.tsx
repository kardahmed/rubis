import type { Metadata } from "next";
import { Fragment } from "react";
import { CarteCompte, TableMouvements } from "@/components/tresorerie";
import Link from "next/link";
import { ChoixDates } from "@/components/ChoixDates";
import { MenuFiltre } from "@/components/MenuFiltre";
import {
  Entete,
  Icone,
  LienBouton,
  Tuiles,
  classeBouton,
  type Chiffre,
} from "@/components/ui";
import { aujourdhui } from "@/lib/calculs";
import { CATEGORIES, nomCategorie } from "@/lib/categories";
import {
  lireProfil,
  listerClients,
  listerDevis,
  listerFactures,
} from "@/lib/donnees";
import {
  compteEspeces,
  lireTresorerie,
  sortiesParCategorie,
  tauxDuProfil,
} from "@/lib/donnees-tresorerie";
import { da } from "@/lib/format";
import { paramsPeriode, periodeDe } from "@/lib/periodes";
import { enDa as enDaProjet } from "@/lib/projets";
import {
  TITRES,
  enDeviseCompte,
  etatCompte,
  lignesTresorerie,
  type DeviseCompte,
} from "@/lib/tresorerie";
import { avecPdf } from "@/lib/pdf-liste-lien";

export const metadata: Metadata = { title: "Trésorerie" };

const AFFICHEES = 30;

// Trésorerie : ses comptes avec leurs deux chiffres, puis les derniers mouvements (décisions du 05/12/2026).
export default async function Tresorerie({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await compteEspeces();
  const annee = new Date().getFullYear();
  const sp = await searchParams;
  const un = (v: string | string[] | undefined) =>
    (Array.isArray(v) ? v[0] : v) ?? "";
  const f = {
    q: un(sp.q),
    compte: un(sp.compte),
    type: un(sp.type),
    categorie: un(sp.categorie),
    client: un(sp.client),
  };
  const jour = aujourdhui();
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au), jour);
  const [t, parCategorie, factures, devis, clients, profil] = await Promise.all(
    [
      lireTresorerie(),
      sortiesParCategorie(annee),
      listerFactures({ brouillons: true }),
      listerDevis(),
      listerClients(),
      lireProfil(),
    ],
  );
  // Les sorties de l'année par groupe de catégories ; la Sadaka à part (règle du 09/12/2026).
  const groupes = [
    ...CATEGORIES.map((g) => ({
      titre: g.titre,
      lignes: parCategorie.filter((c) =>
        g.liste.some(([k]) => k === c.categorie),
      ),
    })),
    { titre: "À classer", lignes: parCategorie.filter((c) => !c.categorie) },
  ].filter((g) => g.lignes.length);
  const sadaka = parCategorie
    .filter((c) => c.categorie === "sadaka")
    .reduce((s, c) => s + c.montant_da, 0);
  const etats = t.comptes.map((c) =>
    etatCompte(c, t.mouvements, t.paiements, t.soldes),
  );
  const toutesLignes = lignesTresorerie(
    t.comptes,
    t.mouvements,
    t.paiements,
    t.nomsBC,
  );
  // Filtres des mouvements (maquette validée le 15/12/2026) : compte, période, type, catégorie, client ou devis.
  const mvt = new Map(t.mouvements.map((m) => [m.id, m]));
  const clientFacture = new Map(factures.map((x) => [x.id, x.client_id]));
  const clientDevis = new Map(devis.map((x) => [x.id, x.client_id]));
  const factureDuPaiement = new Map(
    t.paiements.map((p) => [p.id, p.facture_id]),
  );
  const clientDe = (l: (typeof toutesLignes)[number]) => {
    const m = mvt.get(l.id);
    if (m)
      return (
        (m.facture_id && clientFacture.get(m.facture_id)) ||
        (m.devis_id && clientDevis.get(m.devis_id)) ||
        ""
      );
    const fa = factureDuPaiement.get(l.id);
    return fa ? (clientFacture.get(fa) ?? "") : "";
  };
  const categorieDe = (l: (typeof toutesLignes)[number]) =>
    mvt.get(l.id)?.categorie ?? "";
  const mot = f.q.trim().toLowerCase();
  const lignes = toutesLignes
    .filter((l) => !f.compte || l.deId === f.compte || l.versId === f.compte)
    .filter(
      (l) =>
        !periode.depuis ||
        (l.date >= periode.depuis && l.date <= periode.jusqua),
    )
    .filter(
      (l) =>
        !f.type ||
        (f.type === "paiement" ? l.genre === "paiement" : l.genre === f.type),
    )
    .filter((l) => !f.categorie || categorieDe(l) === f.categorie)
    .filter((l) => !f.client || clientDe(l) === f.client)
    .filter(
      (l) =>
        !mot ||
        [l.titre, l.detail, l.de, l.vers].some((x) =>
          x.toLowerCase().includes(mot),
        ),
    );
  const filtre = !!(
    f.q ||
    f.compte ||
    f.type ||
    f.categorie ||
    f.client ||
    periode.cle
  );
  const taux = tauxDuProfil(profil);
  const enDaL = (l: (typeof lignes)[number]) =>
    enDaProjet(l.montant, l.devise, taux) ?? 0;
  const entrees = lignes
    .filter((l) => l.sens === "entree")
    .reduce((s, l) => s + enDaL(l), 0);
  const sorties = lignes
    .filter((l) => l.sens === "sortie")
    .reduce((s, l) => s + enDaL(l), 0);
  const sadakaPeriode = lignes
    .filter((l) => categorieDe(l) === "sadaka")
    .reduce((s, l) => s + enDaL(l), 0);
  const adresse = (o: Partial<typeof f> = {}) => {
    const u = new URLSearchParams();
    for (const [k, x] of Object.entries({ ...f, ...o })) if (x) u.set(k, x);
    for (const [k, x] of paramsPeriode(periode)) u.set(k, x);
    const s = u.toString();
    return s ? `/tresorerie?${s}` : "/tresorerie";
  };
  const TYPES: [string, string][] = [
    ["paiement", "Paiements de factures"],
    ...Object.entries(TITRES),
  ];

  // Les chiffres du haut : l'argent du travail par devise, puis son argent à lui sur ses comptes en DA.
  const enDevise = (d: DeviseCompte) =>
    etats.filter((e) => e.compte.devise === d);
  const total = (liste: typeof etats, cle: "travail" | "aToi") =>
    liste.reduce((s, e) => s + e[cle], 0);
  const enDa = enDevise("DZD");
  const chiffres: Chiffre[] = [
    {
      label: "Argent du travail en DA",
      valeur: enDeviseCompte(total(enDa, "travail"), "DZD"),
      note:
        enDa.length > 1
          ? `Sur tes ${enDa.length} comptes en DA`
          : "Sur ton compte en DA",
    },
  ];
  for (const [d, nom] of [
    ["USD", "dollars"],
    ["EUR", "euros"],
  ] as const) {
    const liste = enDevise(d);
    if (liste.length)
      chiffres.push({
        label: `Argent du travail en ${nom}`,
        valeur: enDeviseCompte(total(liste, "travail"), d),
        note:
          liste.length > 1
            ? `Sur tes ${liste.length} comptes en ${nom}`
            : `Sur ${liste[0].compte.nom}`,
      });
  }
  const avecArgent = enDa.filter((e) => e.aToi !== 0);
  chiffres.push({
    label: "Ton argent à toi",
    valeur: enDeviseCompte(total(enDa, "aToi"), "DZD"),
    note:
      avecArgent.length === 1
        ? `Sur ${avecArgent[0].compte.nom}`
        : "Sur tes comptes en DA",
  });

  return (
    <>
      <Entete
        titre="Trésorerie"
        sous="Tes comptes, leur solde, et l’argent qui passe de l’un à l’autre."
        actions={
          <>
            <LienBouton href="/tresorerie/sortie" icone="televerser">
              Nouvelle sortie
            </LienBouton>
            <LienBouton href="/tresorerie/achat" icone="cycle">
              Acheter des devises
            </LienBouton>
            <LienBouton
              href="/tresorerie/mouvement"
              genre="principal"
              icone="plus"
            >
              Nouveau mouvement
            </LienBouton>
          </>
        }
      />
      <Tuiles chiffres={chiffres} />
      <section className="pile">
        <div
          className="ligne"
          style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}
        >
          <h2>Tes comptes</h2>
          <LienBouton href="/tresorerie/compte" icone="plus">
            Ajouter un compte
          </LienBouton>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fill, minmax(min(300px, 100%), 1fr))",
            gap: 16,
          }}
        >
          {etats.map((e) => (
            <CarteCompte key={e.compte.id} etat={e} />
          ))}
        </div>
      </section>
      <section className="pile">
        <h2>Sorties {annee} par catégorie</h2>
        {groupes.length === 0 ? (
          <p className="sous">Aucune sortie cette année.</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <thead>
                <tr>
                  <th scope="col">Catégorie</th>
                  <th scope="col" className="num">
                    Sorties
                  </th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {groupes.map((g) => (
                  <Fragment key={g.titre}>
                    <tr>
                      <td className="fort" colSpan={2}>
                        {g.titre}
                      </td>
                      <td className="num fort">
                        {da(g.lignes.reduce((s, c) => s + c.montant_da, 0))}
                      </td>
                    </tr>
                    {g.lignes
                      .sort((a, b) => b.montant_da - a.montant_da)
                      .map((c) => (
                        <tr key={`${g.titre}-${c.categorie}`}>
                          <td style={{ paddingLeft: 28 }}>
                            {c.categorie
                              ? nomCategorie(c.categorie)
                              : "Sans catégorie"}
                          </td>
                          <td className="num">{c.nombre}</td>
                          <td className="num">
                            {da(c.montant_da)}
                            {c.sans_taux > 0 && (
                              <div className="petit">
                                + {c.sans_taux} sans taux
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {sadaka > 0 && (
          <p className="remarque">
            <Icone nom="coche" taille={16} />
            <span>
              Sadaka {annee} : {da(sadaka)}, la rémunération versée par la
              banque, comptée sur son montant brut.
            </span>
          </p>
        )}
      </section>
      <section className="pile" id="mouvements">
        <div className="ligne entre" style={{ flexWrap: "wrap", gap: 12 }}>
          <h2>Mouvements</h2>
          <a
            href={adresse().replace("/tresorerie", "/tresorerie/export")}
            className={classeBouton()}
          >
            <Icone nom="telecharger" />
            Exporter (Excel)
          </a>
          <a
            href={avecPdf(
              adresse().replace("/tresorerie", "/tresorerie/export"),
            )}
            target="_blank"
            rel="noreferrer"
            className={classeBouton()}
          >
            <Icone nom="telecharger" />
            Exporter (PDF)
          </a>
        </div>
        <div className="barre-filtres">
          <form
            role="search"
            className="recherche controle"
            action="/tresorerie"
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
              aria-label="Rechercher un mouvement"
              placeholder="Libellé, chèque, facture"
            />
          </form>
          <MenuFiltre
            label="Compte"
            valeur={t.comptes.find((c) => c.id === f.compte)?.nom ?? "Tous"}
            actif={!!f.compte}
            choix={[
              { label: "Tous", href: adresse({ compte: "" }), on: !f.compte },
              ...t.comptes.map((c) => ({
                label: c.nom,
                href: adresse({ compte: c.id }),
                on: f.compte === c.id,
              })),
            ]}
          />
          <MenuFiltre
            label="Type"
            valeur={TYPES.find(([k]) => k === f.type)?.[1] ?? "Tous"}
            actif={!!f.type}
            choix={[
              { label: "Tous", href: adresse({ type: "" }), on: !f.type },
              ...TYPES.map(([k, l]) => ({
                label: l,
                href: adresse({ type: k }),
                on: f.type === k,
              })),
            ]}
          />
          <MenuFiltre
            label="Catégorie"
            valeur={f.categorie ? nomCategorie(f.categorie) : "Toutes"}
            actif={!!f.categorie}
            choix={[
              {
                label: "Toutes",
                href: adresse({ categorie: "" }),
                on: !f.categorie,
              },
              ...CATEGORIES.flatMap((g) =>
                g.liste.map(([k, l], i) => ({
                  label: l,
                  href: adresse({ categorie: k }),
                  on: f.categorie === k,
                  groupe: i === 0 ? g.titre : undefined,
                })),
              ),
            ]}
          />
          <MenuFiltre
            label="Client"
            valeur={clients.find((c) => c.id === f.client)?.nom ?? "Tous"}
            actif={!!f.client}
            choix={[
              { label: "Tous", href: adresse({ client: "" }), on: !f.client },
              ...clients.map((c) => ({
                label: c.nom,
                href: adresse({ client: c.id }),
                on: f.client === c.id,
              })),
            ]}
          />
          {filtre && (
            <Link href="/tresorerie#mouvements" className="lien-effacer">
              Effacer
            </Link>
          )}
          <ChoixDates
            chemin="/tresorerie"
            autres={new URL(adresse(), "http://x").searchParams.toString()}
            cle={periode.cle}
            du={periode.depuis}
            au={periode.jusqua}
            jour={jour}
          />
        </div>
        {filtre && (
          <Tuiles
            chiffres={[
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
              {
                label: "Sadaka",
                valeur: da(sadakaPeriode),
                note: "sur la période",
              },
            ]}
          />
        )}
        {lignes.length === 0 ? (
          <p className="sous">
            {toutesLignes.length
              ? "Aucun mouvement ne correspond."
              : "Aucun mouvement pour l’instant. Les paiements de tes factures, tes versements, tes retraits, tes achats de devises et tes sorties s’afficheront ici."}
          </p>
        ) : (
          <>
            <TableMouvements
              lignes={filtre ? lignes : lignes.slice(0, AFFICHEES)}
            />
            {!filtre && lignes.length > AFFICHEES && (
              <p className="petit">
                Les {AFFICHEES} derniers mouvements sont affichés. Choisis une
                période ou un compte pour voir les autres.
              </p>
            )}
          </>
        )}
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>
          L’argent du travail, c’est ce que Rubis suit : les paiements, les
          versements, les retraits, les achats de devises et les sorties. Le
          solde de la banque, c’est toi qui le mets à jour. La différence entre
          les deux, c’est ton argent à toi.
        </span>
      </p>
      <p className="remarque">
        <Icone nom="coche" taille={16} />
        <span>
          L’encaissé ne change pas : il compte tous les paiements, sur un compte
          ou en main.
        </span>
      </p>
    </>
  );
}
