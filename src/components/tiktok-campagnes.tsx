import { nombre } from '@/lib/format'
import { ICONE_DIFFUSION, coutParResultat, decimal, enDollarsSiPossible, repetition } from '@/lib/meta-libelles'
import { diffusionTiktok } from '@/lib/tiktok-envoi'
import { typeCoutTiktok, type ResultatTiktok, type TotauxTiktok } from '@/lib/tiktok-libelles'
import { Pastille } from './pastilles'

// Les colonnes de chiffres d'une ligne lue chez TikTok, les mêmes que pour Meta (en-têtes : EnTetesChiffres).

const VIDE = <span className="sous">—</span>

export function ChiffresTiktok({ totaux, devise, resultat }: { totaux: TotauxTiktok | null; devise: string; resultat: ResultatTiktok | null }) {
  if (!totaux || (totaux.impressions === 0 && totaux.depense === 0)) {
    return (
      <>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
        <td className="num">{VIDE}</td>
      </>
    )
  }
  const rep = repetition(totaux.impressions, totaux.couverture)
  const depense = enDollarsSiPossible(totaux.depense, devise, totaux.dollars)
  const cout = resultat ? coutParResultat(totaux.depense, totaux.dollars, resultat.valeur, typeCoutTiktok(resultat), devise) : null
  return (
    <>
      <td className="num">
        {resultat === null ? (
          VIDE
        ) : (
          <div className="deux-lignes">
            <span className="fort">{nombre(resultat.valeur)}</span>
            <span className="petit">{resultat.nom}</span>
          </div>
        )}
      </td>
      <td className="num">{totaux.couverture ? nombre(totaux.couverture) : VIDE}</td>
      <td className="num">{nombre(totaux.impressions)}</td>
      <td className="num">{rep === null ? VIDE : decimal(rep)}</td>
      <td className="num">
        <div className="deux-lignes">
          <span className="fort">{depense.dit}</span>
          {depense.dessous && <span className="petit">{depense.dessous}</span>}
        </div>
      </td>
      <td className="num">
        {cout ? (
          <div className="deux-lignes">
            <span>{cout.dit}</span>
            {cout.dessous && <span className="petit">{cout.dessous}</span>}
          </div>
        ) : (
          VIDE
        )}
      </td>
    </>
  )
}

// L'état de diffusion sur TikTok d'une campagne, d'un ad set (au masculin) ou d'une pub.
export function DiffusionTiktok({ o, masculin }: { o: { etat: string; statut: string }; masculin?: boolean }) {
  const d = diffusionTiktok(o, masculin)
  return (
    <Pastille genre={d.ton} icone={ICONE_DIFFUSION[d.ton]}>
      {d.label}
    </Pastille>
  )
}
