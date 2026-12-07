import type { Metadata } from 'next'
import Link from 'next/link'
import { ChoixClientAudience } from '@/components/ChoixClientAudience'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, Message, Tuiles, classeBouton } from '@/components/ui'
import { dateFr, jourDe } from '@/lib/calculs'
import { listerAudiences } from '@/lib/donnees-audiences'
import { nombre } from '@/lib/format'
import { resumeAudience } from '@/lib/meta'
import { TYPES_AUDIENCE, ciblageDepuisMeta } from '@/lib/meta-audiences'
import { lireAudiencesMaintenant, rattacherAudience, reprendreEnregistree, supprimerCiblage } from './actions'

export const metadata: Metadata = { title: 'Audiences' }

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  lues: { genre: 'ok', texte: 'Les audiences sont relues.' },
  creee: { genre: 'ok', texte: 'L’audience est créée chez Meta. Meta la remplit dans les heures qui viennent.' },
  rattachee: { genre: 'ok', texte: 'Le client de l’audience est enregistré.' },
  reprise: { genre: 'ok', texte: 'L’audience enregistrée est reprise comme ciblage.' },
  ciblage_retire: { genre: 'ok', texte: 'Le ciblage est retiré.' },
  reconnecter: { genre: 'erreur', texte: 'Meta a fermé la connexion. Reconnecte Meta, puis recommence.' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}
// Meta donne une fourchette ; sous 1 000 personnes, il ne dit pas combien.
const taille = (b: number | null, h: number | null) =>
  (h && h <= 1000) || (b === 1000 && (!h || h === 1000)) ? 'Moins de 1 000' : b && h ? (b === h ? nombre(b) : `${nombre(b)} à ${nombre(h)}`) : b ? `${nombre(b)} et plus` : '—'

// Les audiences de mes comptes Meta, chacune rattachée à un client, et mes ciblages enregistrés (écran 11).
// Une agence ne voit que les audiences et les ciblages rattachés à ses clients.
export default async function Audiences({ searchParams }: { searchParams: Promise<{ etat?: string; message?: string }> }) {
  const { etat, message } = await searchParams
  const info = etat ? MESSAGES[etat] : undefined
  const { audiences, enregistrees, ciblages, comptes, clients } = await listerAudiences()
  const nomCompte = (id: string) => comptes.find((c) => c.id === id)?.nom || id
  const sansClient = audiences.filter((a) => !a.client_id)
  const nomClient = (id: string | null) => clients.find((c) => c.id === id)?.nom ?? 'Sans client'
  return (
    <>
      <Entete
        retour={{ href: '/mes-informations/meta', label: 'Meta' }}
        titre="Audiences"
        sous={`Les audiences de tes comptes pub Meta, lues par Rubis, et tes ciblages enregistrés.${comptes.length ? ` Comptes lus : ${comptes.map((c) => c.nom || c.id).join(', ')}.` : ''}`}
        actions={
          <>
            <form action={lireAudiencesMaintenant}>
              <button type="submit" className={classeBouton()}>
                <Icone nom="cycle" />
                Lire maintenant
              </button>
            </form>
            <Link href="/mes-informations/meta/audiences/nouvelle" className={classeBouton('principal')}>
              <Icone nom="plus" />
              Créer une audience
            </Link>
          </>
        }
      />
      {info && (
        <Message genre={info.genre}>
          {info.texte}
          {message ? ` ${message}` : ''}
        </Message>
      )}
      <Tuiles
        chiffres={[
          { label: 'Audiences personnalisées et similaires', valeur: nombre(audiences.length), note: `Sur ${comptes.length} compte${comptes.length > 1 ? 's' : ''} pub` },
          { label: 'À rattacher à un client', valeur: nombre(sansClient.length), note: 'Aucune agence ne la voit en attendant', ton: sansClient.length ? 'alerte' : undefined },
          { label: 'Ciblages enregistrés dans Rubis', valeur: nombre(ciblages.length), note: 'À reprendre sur un autre ad set' },
        ]}
      />
      {sansClient.length > 0 && (
        <Message genre="erreur">
          {sansClient.length > 1
            ? `${sansClient.length} audiences ne sont rattachées à aucun client. Rattache chacune à son client : elle apparaîtra dans les plans de ce client et de son agence.`
            : '1 audience n’est rattachée à aucun client. Rattache-la à son client : elle apparaîtra dans les plans de ce client et de son agence.'}
        </Message>
      )}

      <section className="pile">
        <h2>Audiences personnalisées et similaires</h2>
        {audiences.length === 0 ? (
          <p className="sous">Aucune audience lue pour l’instant. Clique « Lire maintenant », ou crée la première.</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <thead>
                <tr>
                  <th scope="col">Audience</th>
                  <th scope="col" className="droite">
                    Taille
                  </th>
                  <th scope="col">Client</th>
                  <th scope="col">Compte pub</th>
                  <th scope="col">Mise à jour</th>
                  <th scope="col">État</th>
                </tr>
              </thead>
              <tbody>
                {audiences.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{a.nom}</span>
                        <span className="petit sous">{TYPES_AUDIENCE[a.type] ?? 'Autre'}</span>
                      </div>
                    </td>
                    <td className="droite">{taille(a.taille_basse, a.taille_haute)}</td>
                    <td>
                      <ChoixClientAudience id={a.id} valeur={a.client_id ?? ''} clients={clients} action={rattacherAudience} />
                    </td>
                    <td>{nomCompte(a.compte_id)}</td>
                    <td>{a.maj_le ? dateFr(jourDe(a.maj_le)) : '—'}</td>
                    <td>
                      {a.pret ? (
                        <Pastille genre="ok" icone="coche">
                          Prête
                        </Pastille>
                      ) : (
                        <Pastille genre="alerte" icone="alerte">
                          {a.etat || 'À voir dans Meta'}
                        </Pastille>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="pile">
        <h2>Audiences enregistrées dans Meta</h2>
        {enregistrees.length === 0 ? (
          <p className="sous">Aucune audience enregistrée dans Meta.</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <thead>
                <tr>
                  <th scope="col">Audience enregistrée</th>
                  <th scope="col">Réglages repris</th>
                  <th scope="col">Reprendre comme ciblage, pour</th>
                </tr>
              </thead>
              <tbody>
                {enregistrees.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{e.nom}</span>
                        <span className="petit sous">{nomCompte(e.compte_id)}</span>
                      </div>
                    </td>
                    <td className="sous">{resumeAudience(ciblageDepuisMeta(e.ciblage)) || '—'}</td>
                    <td>
                      <ChoixClientAudience id={e.id} valeur="" clients={clients} action={reprendreEnregistree} vide="Choisir le client" libelle="Reprendre comme ciblage pour ce client" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Meta laisse Rubis lire tes audiences enregistrées, mais pas en créer ni les modifier. Pour les réutiliser dans Rubis, reprends-les comme ciblage.</span>
        </p>
      </section>

      <section className="pile">
        <h2>Tes ciblages enregistrés dans Rubis</h2>
        {ciblages.length === 0 ? (
          <p className="sous">Aucun ciblage enregistré. Dans un ad set Meta, clique « Enregistrer ce ciblage ».</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <thead>
                <tr>
                  <th scope="col">Ciblage</th>
                  <th scope="col">Client</th>
                  <th scope="col">Réglages</th>
                  <th scope="col">Enregistré le</th>
                  <th scope="col">
                    <span className="hors-ecran">Retirer</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ciblages.map((g) => (
                  <tr key={g.id}>
                    <td className="fort">{g.nom}</td>
                    <td>{nomClient(g.client_id)}</td>
                    <td className="sous">{resumeAudience(g.audience)}</td>
                    <td>{dateFr(jourDe(g.created_at))}</td>
                    <td>
                      <form action={supprimerCiblage}>
                        <input type="hidden" name="id" value={g.id} />
                        <button type="submit" className="lien-action">
                          Retirer
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Une agence voit seulement les audiences et les ciblages rattachés à ses clients. Un compte commun à plusieurs clients ne mélange donc rien.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>La taille est celle que Meta donne, en fourchette. Rubis relit les audiences toutes les cinq heures, et quand tu cliques « Lire maintenant ».</span>
      </p>
    </>
  )
}
