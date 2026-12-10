import type { Metadata } from 'next'
import { Imprimer } from '@/components/Imprimer'
import { Entete, LienBouton, Message, Tuiles } from '@/components/ui'
import { dateFr, nomMois } from '@/lib/calculs'
import { GROUPES, lireCaisse } from '@/lib/caisse'
import { impot } from '@/lib/fiscal'
import { da } from '@/lib/format'
import { jourCourant } from '@/lib/jour'
import { enDeviseCompte } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Point de caisse' }

const decaler = (mois: string, n: number) => {
  const d = new Date(`${mois}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 7)
}

// Le point de caisse d'un mois (lot 6, maquette validée le 09/12/2026).
export default async function PointDeCaisse({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const jour = await jourCourant()
  const demande = (await searchParams).mois ?? ''
  const mois = /^\d{4}-(0[1-9]|1[0-2])$/.test(demande) && demande <= jour.slice(0, 7) ? demande : jour.slice(0, 7)
  const c = await lireCaisse(mois)
  const variation = c.capitalFin - c.capitalDebut
  const nom = `${nomMois(`${mois}-01`)} ${mois.slice(0, 4)}`
  const pourToi = c.parGroupe.get('toi') ?? 0
  const avance = c.avances.reduce((s, a) => s + a.reste, 0)
  // IFU de l'année : sur ce qui est encaissé depuis janvier, jusqu'à la fin de ce mois.
  const ifu = impot(c.encaisseAnnee, c.profil.ifu_taux, c.profil.ifu_minimum)

  return (
    <>
      <Entete
        retour={{ href: '/tresorerie', label: 'Trésorerie' }}
        titre={`Point de caisse · ${nom}`}
        sous="Ce qui est entré, ce qui est sorti, et ce qu’il reste à l’agence à la fin du mois."
        actions={
          <>
            <LienBouton href={`/tresorerie/caisse?mois=${decaler(mois, -1)}`}>Mois précédent</LienBouton>
            {mois < jour.slice(0, 7) && <LienBouton href={`/tresorerie/caisse?mois=${decaler(mois, 1)}`}>Mois suivant</LienBouton>}
            <Imprimer label="Télécharger en PDF" />
          </>
        }
      />
      <Tuiles
        chiffres={[
          { label: 'Entré ce mois', valeur: da(c.entre), note: `${c.nbEntrees} paiement${c.nbEntrees > 1 ? 's' : ''} reçu${c.nbEntrees > 1 ? 's' : ''}` },
          { label: 'Sorti ce mois', valeur: da(c.sorti), note: `dont ${da(pourToi)} pour toi` },
          { label: 'Capital de l’agence', valeur: da(c.capitalFin), note: `${variation >= 0 ? '+' : '−'} ${da(Math.abs(variation))} sur le mois` },
          ...(avance > 0 ? [{ label: 'Avancé, pas encore rendu', valeur: da(avance), note: c.avances.map((a) => [a.nom, a.facture].filter(Boolean).join(', ')).join(' ; ') }] : []),
        ]}
      />
      {c.sansTaux && <Message genre="erreur">Un compte en devises n’a pas de taux dans « Mes informations » : il n’est pas compté dans le capital en DA.</Message>}
      <section className="pile">
        <h2>Sorties par groupe</h2>
        <div className="tableau bloc">
          <table>
            <tbody>
              {GROUPES.filter(([g]) => g !== 'aucun' || c.parGroupe.get('aucun')).map(([g, titre, contenu]) => (
                <tr key={g}>
                  <td className="fort">{titre}</td>
                  <td className="sous">{contenu}</td>
                  <td className="num fort">− {da(c.parGroupe.get(g) ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="pile">
        <h2>Comptes : début et fin du mois</h2>
        <div className="tableau bloc">
          <table>
            <thead>
              <tr>
                <th scope="col">Compte</th>
                <th scope="col" className="num">Au {dateFr(c.du)}</th>
                <th scope="col" className="num">Au {dateFr(c.au)}</th>
              </tr>
            </thead>
            <tbody>
              {c.comptes.map((x) => (
                <tr key={x.compte.id}>
                  <td className="fort">{x.compte.nom}</td>
                  <td className="num">{enDeviseCompte(x.debut, x.compte.devise)}</td>
                  <td className="num fort">{enDeviseCompte(x.fin, x.compte.devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="remarque">C’est l’argent du travail de chaque compte, celui que Rubis suit.</p>
      </section>
      <section className="pile carte" style={{ maxWidth: 620 }}>
        <h2>Mis de côté</h2>
        <div className="cle-valeur">
          <span>IFU de l’année ({String(c.profil.ifu_taux).replace('.', ',')} % de ce qui est encaissé)</span>
          <span>{da(ifu.du)}</span>
        </div>
        <div className="cle-valeur">
          <span>Déjà sorti en « Impôts et cotisations »</span>
          <span>{da(c.impotsAnnee)}</span>
        </div>
        <div className="cle-valeur fort">
          <span>À mettre de côté</span>
          <span>{da(Math.max(0, ifu.du - c.impotsAnnee))}</span>
        </div>
      </section>
      <Message genre={variation >= 0 ? 'ok' : 'erreur'}>
        {variation >= 0
          ? `${nom} se ferme en positif : l’agence a gagné ${da(variation)} de capital, après ce que tu as pris pour toi.`
          : `${nom} se ferme en négatif : l’agence a perdu ${da(-variation)} de capital.`}
      </Message>
    </>
  )
}
