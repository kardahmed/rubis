import { ajouterJours, dateFr, jourDe } from '@/lib/calculs'
import { Icone, classeBouton } from './ui'

// Sept jours avant la fin de la connexion à Meta (proposition validée le 31/12/2026) : le rappel, avec « Reconnecter ».
// Sur la page Meta, et sur la page Publications d'un projet qui a des envois automatiques programmés.
export function RappelConnexionMeta({ expire, jour }: { expire: string | null; jour: string }) {
  const fin = expire ? jourDe(expire) : null
  if (!fin || fin < jour || fin > ajouterJours(jour, 7)) return null
  return (
    <div className="remarque attention ligne entre" style={{ flexWrap: 'wrap', gap: 12, margin: 0 }}>
      <span className="ligne" style={{ gap: 8, flexWrap: 'nowrap', flex: '1 1 420px' }}>
        <Icone nom="alerte" taille={16} />
        <span>Connexion Meta à renouveler avant le {dateFr(fin)} : après, les publications programmées ne partent pas.</span>
      </span>
      {/* Un formulaire, pas un lien : le départ vers Meta est une vraie navigation du navigateur, jamais un préchargement. */}
      <form method="get" action="/api/meta/connexion">
        <button type="submit" className={classeBouton('principal')}>
          <Icone nom="cycle" />
          Reconnecter
        </button>
      </form>
    </div>
  )
}
