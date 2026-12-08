import { EVENEMENTS, STRATEGIES, type Reglage } from '@/lib/meta-envoi'

// Ce que l'objectif demande en plus à l'envoi (pixel, formulaire instantané, application, catalogue) et la stratégie d'enchère.
export function ReglagesObjet({ reglage, objectif, pixels, formulaires, unite }: { reglage: Reglage | null; objectif: string; pixels: { id: string; nom: string }[]; formulaires: { id: string; nom: string; page: string }[]; unite: string }) {
  const ventes = objectif.startsWith('Ventes')
  const valeur = reglage?.optimisation === 'VALUE'
  return (
    <section className="pile">
      <h2>Réglages de l’objectif</h2>
      <div className="ligne" style={{ alignItems: 'start', flexWrap: 'wrap' }}>
        {(reglage?.besoin === 'pixel' || ventes) && (
          <>
            <div className="champ moyen">
              <label htmlFor="pixel">Pixel du site{reglage?.besoin === 'pixel' ? '' : ' (catalogue)'}</label>
              <select id="pixel" name="pixel" className="choix" defaultValue={pixels.length === 1 ? pixels[0].id : ''} required={reglage?.besoin === 'pixel'}>
                <option value="">{pixels.length ? 'Choisir' : 'Aucun pixel sur ce compte'}</option>
                {pixels.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom} ({p.id})
                  </option>
                ))}
              </select>
            </div>
            <div className="champ moyen">
              <label htmlFor="evenement">Évènement à optimiser</label>
              <select id="evenement" name="evenement" className="choix" defaultValue={reglage?.evenement ?? (ventes ? 'PURCHASE' : 'LEAD')}>
                {EVENEMENTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        {reglage?.besoin === 'formulaire' && (
          <div className="champ moyen">
            <label htmlFor="formulaire">Formulaire instantané</label>
            <select id="formulaire" name="formulaire" className="choix" required defaultValue={formulaires.length === 1 ? formulaires[0].id : ''}>
              <option value="">{formulaires.length ? 'Choisir' : 'Aucun formulaire actif sur les pages du client'}</option>
              {formulaires.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.page} · {f.nom}
                </option>
              ))}
            </select>
            <span className="petit">Crée le formulaire dans Meta (page du client, Outils de publication, Formulaires) : il apparaît ici.</span>
          </div>
        )}
        {(reglage?.besoin === 'app' || reglage?.besoin === 'app_evenement') && (
          <>
            <div className="champ moyen">
              <label htmlFor="app">Identifiant de l’application (Meta)</label>
              <input id="app" name="app" inputMode="numeric" required placeholder="123456789012345" />
            </div>
            <div className="champ">
              <label htmlFor="magasin">Adresse dans le magasin</label>
              <input id="magasin" name="magasin" type="url" required placeholder="https://play.google.com/store/apps/details?id=…" />
            </div>
          </>
        )}
        {ventes && (
          <>
            <div className="champ moyen">
              <label htmlFor="catalogue">Catalogue (facultatif)</label>
              <input id="catalogue" name="catalogue" inputMode="numeric" placeholder="Identifiant du catalogue" />
            </div>
            <div className="champ moyen">
              <label htmlFor="ensemble">Ensemble de produits</label>
              <input id="ensemble" name="ensemble" inputMode="numeric" placeholder="Identifiant de l’ensemble" />
              <span className="petit">Avec un catalogue, les pubs montrent les produits (nom et prix) au lieu du créatif.</span>
            </div>
          </>
        )}
        <div className="champ moyen">
          <label htmlFor="strategie">Stratégie d’enchère</label>
          <select id="strategie" name="strategie" className="choix" defaultValue="LOWEST_COST_WITHOUT_CAP">
            {STRATEGIES.filter(([v]) => v !== 'LOWEST_COST_WITH_MIN_ROAS' || valeur).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <span className="petit">{STRATEGIES.map(([, l, d]) => `${l} : ${d}`).join(' ')}</span>
        </div>
        <div className="champ court">
          <label htmlFor="enchere_montant">Coût ou plafond ({unite})</label>
          <input id="enchere_montant" name="enchere_montant" inputMode="decimal" placeholder="Si objectif de coût ou plafond" />
        </div>
        {valeur && (
          <div className="champ court">
            <label htmlFor="roas">ROAS minimum</label>
            <input id="roas" name="roas" inputMode="decimal" placeholder="ex. 2,5" />
          </div>
        )}
      </div>
    </section>
  )
}

