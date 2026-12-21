import { nombre } from '@/lib/format'
import type { Barre, QuiRepond as Lu } from '@/lib/qui-repond'

// Rapport client enrichi (ligne 9, maquette validée le 15/12/2026) : « Qui répond le mieux ». Tout est en parts des résultats.
// Un bloc ne s'affiche que s'il y a assez de résultats pour être sûr.

// « d'appels », « de prospects ».
const de = (mot: string) => (/^[aeiouyhéèêâîôû]/i.test(mot) ? `d’${mot}` : `de ${mot}`)
// La vignette vient de Meta : seule une adresse https de ses serveurs d'images s'affiche.
const sure = (url: string) => {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && /(^|\.)(fbcdn\.net|facebook\.com|fbsbx\.com|cdninstagram\.com)$/.test(u.hostname) ? url : ''
  } catch {
    return ''
  }
}
// Une seule teinte, du plus clair au plus foncé.
const teinte = (t: number) => {
  const g = Math.round(235 - t * (235 - 27))
  return `rgb(${g},${g},${Math.round(239 - t * (239 - 31))})`
}

function Barres({ lignes }: { lignes: Barre[] }) {
  const max = Math.max(...lignes.map((l) => l.pct), 1)
  return (
    <>
      {lignes.map((l) => (
        <div key={l.nom} className="qui-barre">
          <span>{l.nom}</span>
          <div role="img" aria-label={`${l.pct} %`}>
            <i className={l.nom === 'Autres' ? 'autres' : undefined} style={{ width: `${Math.round((l.pct / max) * 100)}%` }} />
          </div>
          <b>{l.pct} %</b>
        </div>
      ))}
    </>
  )
}

// « sous » : de quel budget on parle (« Bon de commande 202523409 »). « pourMoi » : la note qui me dit ce que le client voit.
// « carte » : la page montre déjà la carte animée (Ads de l'espace client), qui a l'âge et le genre, les wilayas et les heures :
// il ne reste que « Meilleur créatif » (ce qui fait doublon se retire).
export function QuiRepond({ q: lu, sous, pourMoi = false, carte = false }: { q: Lu; sous: string; pourMoi?: boolean; carte?: boolean }) {
  const q = carte ? { ...lu, ageGenre: null, wilayas: null, heures: null } : lu
  if (!q.ageGenre && !q.wilayas && !q.heures && !q.meilleur) return null
  const vignette = q.meilleur ? sure(q.meilleur.vignette) : ''
  const max = q.heures ? Math.max(...q.heures.parts, 1) : 1
  return (
    <section className="qui">
      <div>
        <h2>Qui répond le mieux</h2>
        <p className="sous">
          {sous} · {nombre(q.total)} {q.resultats}.
        </p>
      </div>
      <div className="qui-blocs">
        {q.ageGenre && (
          <div className="bloc qui-bloc">
            <div>
              <b>Âge et genre</b>
              <span className="petit">Part des {q.resultats}</span>
            </div>
            <Barres lignes={q.ageGenre} />
          </div>
        )}
        {q.wilayas && (
          <div className="bloc qui-bloc">
            <div>
              <b>Wilayas</b>
              <span className="petit">Part des {q.wilayasDe}</span>
            </div>
            <Barres lignes={q.wilayas} />
          </div>
        )}
        {q.heures && (
          <div className="bloc qui-bloc">
            <div>
              <b>Heures</b>
              <span className="petit">Quand les {q.resultats} arrivent</span>
            </div>
            <div className="qui-heures" role="img" aria-label={`${q.heures.creneau} ${q.heures.phrase}`}>
              <div>
                {q.heures.parts.map((p, h) => (
                  <i key={h} title={`${h} h : ${String(p).replace('.', ',')} %`} style={{ background: teinte(p / max) }} />
                ))}
              </div>
              <div className="petit">
                <span>0 h</span>
                <span>6 h</span>
                <span>12 h</span>
                <span>18 h</span>
                <span>23 h</span>
              </div>
            </div>
            <span>
              <b>{q.heures.creneau}</b> {q.heures.phrase}
            </span>
          </div>
        )}
        {q.meilleur && (
          <div className="bloc qui-bloc">
            <div>
              <b>Meilleur créatif</b>
              <span className="petit">La pub qui a amené le plus {de(q.resultats)}</span>
            </div>
            <div className="qui-creatif">
              <span className="qui-vignette" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {vignette && <img src={vignette} alt="" width={84} height={112} loading="lazy" referrerPolicy="no-referrer" />}
                {q.meilleur.video && (
                  <span className="qui-lecture">
                    <svg width="12" height="12" viewBox="0 0 10 10">
                      <path d="M3 2l5 3-5 3z" fill="#1B1B1F" />
                    </svg>
                  </span>
                )}
              </span>
              <div>
                <b style={{ overflowWrap: 'anywhere' }}>{q.meilleur.nom}</b>
                <span className="sous">{q.meilleur.format}</span>
                <span className="qui-score">
                  {nombre(q.meilleur.resultats)} {q.resultats} sur {nombre(q.meilleur.sur)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
      {pourMoi && (
        <p className="petit" style={{ maxWidth: 900 }}>
          Le client voit des parts et des nombres de résultats. Il ne voit ni tes comptes pub, ni tes coûts, ni ta marge. Un bloc ne s’affiche que s’il y a assez de résultats pour être sûr.
        </p>
      )}
    </section>
  )
}
