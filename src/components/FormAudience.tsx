'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { creerAudience } from '@/app/(app)/mes-informations/meta/audiences/actions'
import { Champ, Entete, Icone, Message, classeBouton } from './ui'

// « Créer une audience » (écran 13) : le type, puis ce qu'il demande, le nom et le client. Elle est créée chez Meta.
type Props = {
  comptes: { id: string; nom: string }[]
  pixels: Record<string, { id: string; nom: string }[]>
  videos: Record<string, { id: string; nom: string; apercu: string }[]>
  evenementsVideo: [string, string][]
  pages: { id: string; nom: string }[]
  audiences: { id: string; compte_id: string; nom: string }[]
  clients: { id: string; nom: string }[]
  client: string
}
const TYPES: [string, string][] = [
  ['site', 'Visiteurs du site'],
  ['interactions', 'Interactions avec la page ou Instagram'],
  ['video', 'Personnes qui ont regardé une vidéo'],
  ['liste', 'Liste de clients'],
  ['similaire', 'Similaire'],
]
const EVENEMENTS = [
  ['Purchase', 'Achat'],
  ['Lead', 'Prospect'],
  ['AddToCart', 'Ajout au panier'],
  ['InitiateCheckout', 'Début de commande'],
  ['ViewContent', 'Vue d’un contenu'],
  ['Contact', 'Contact'],
]

export function FormAudience(p: Props) {
  const [etat, action, enCours] = useActionState(creerAudience, {})
  const v = etat.valeurs ?? {}
  const [type, setType] = useState(v.type ?? 'site')
  const [compte, setCompte] = useState(v.compte ?? p.comptes[0]?.id ?? '')
  const [qui, setQui] = useState(v.qui ?? 'tout')
  const [jours, setJours] = useState(v.jours ?? '30')
  const pixels = p.pixels[compte] ?? []
  const origines = p.audiences.filter((a) => a.compte_id === compte)
  return (
    <form action={action} className="pile" style={{ gap: 24, maxWidth: 820 }}>
      <Entete retour={{ href: '/mes-informations/meta/audiences', label: 'Audiences' }} titre="Créer une audience" sous="Elle est créée chez Meta, sur le compte pub choisi." />
      <div className="rangee">
        <div className="champ">
          <label htmlFor="type">Type d’audience</label>
          <select id="type" name="type" className="choix" value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="champ">
          <label htmlFor="compte">Compte pub</label>
          <select id="compte" name="compte" className="choix" value={compte} onChange={(e) => setCompte(e.target.value)} required>
            {p.comptes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom || c.id}
              </option>
            ))}
          </select>
        </div>
      </div>

      {type === 'site' && (
        <>
          <div className="rangee">
            <div className="champ">
              <label htmlFor="pixel">Pixel</label>
              <select id="pixel" name="pixel" className="choix" defaultValue={v.pixel ?? pixels[0]?.id ?? ''} key={compte} required>
                {pixels.length === 0 && <option value="">Aucun pixel sur ce compte</option>}
                {pixels.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="rangee">
            <div className="champ">
              <label htmlFor="qui">Personnes qui</label>
              <select id="qui" name="qui" className="choix" value={qui} onChange={(e) => setQui(e.target.value)}>
                <option value="tout">Ont visité une page du site</option>
                <option value="page">Ont visité une page précise</option>
                <option value="evenement">Ont fait un événement</option>
              </select>
            </div>
            {qui === 'page' && <Champ id="page_url" label="L’adresse de la page contient" maxLength={200} placeholder="/collection" defaultValue={v.page_url ?? ''} required />}
            {qui === 'evenement' && (
              <div className="champ">
                <label htmlFor="evenement">Événement</label>
                <select id="evenement" name="evenement" className="choix" defaultValue={v.evenement ?? 'Purchase'}>
                  {EVENEMENTS.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <Champ id="jours" label="Pendant" unite="jours" taille="court" droite inputMode="numeric" value={jours} onChange={(e) => setJours(e.target.value)} required />
          </div>
        </>
      )}

      {type === 'interactions' && (
        <div className="rangee">
          <div className="champ">
            <label htmlFor="source">Sur</label>
            <select id="source" name="source" className="choix" defaultValue={v.source ?? 'page'}>
              <option value="page">La page Facebook</option>
              <option value="instagram">Le compte Instagram de la page</option>
            </select>
          </div>
          <div className="champ">
            <label htmlFor="page">Page Facebook</label>
            <select id="page" name="page" className="choix" defaultValue={v.page ?? ''} required>
              <option value="" disabled>
                Choisir
              </option>
              {p.pages.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nom}
                </option>
              ))}
            </select>
          </div>
          <Champ id="jours" label="Pendant" unite="jours" taille="court" droite inputMode="numeric" value={jours} onChange={(e) => setJours(e.target.value)} required />
        </div>
      )}

      {type === 'video' && (
        <div className="pile" style={{ gap: 12 }}>
          <div className="champ">
            <span className="petit fort">Vidéos du compte</span>
            {(p.videos[compte] ?? []).length === 0 ? (
              <p className="sous">Aucune vidéo dans la bibliothèque de ce compte pub.</p>
            ) : (
              <div className="pile" style={{ gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                {(p.videos[compte] ?? []).map((x) => (
                  <label key={x.id} className="ligne" style={{ gap: 10 }}>
                    <input type="checkbox" name="videos" value={x.id} />
                    {x.apercu && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={x.apercu} alt="" width={48} height={48} style={{ borderRadius: 12, objectFit: 'cover' }} />
                    )}
                    <span>{x.nom}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="rangee">
            <div className="champ">
              <label htmlFor="evenement_video">Ce qu’ils ont regardé</label>
              <select id="evenement_video" name="evenement_video" className="choix" defaultValue={v.evenement_video ?? 'video_completed'}>
                {p.evenementsVideo.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <Champ id="jours" label="Pendant (jours)" taille="court" type="number" min={1} max={365} value={jours} onChange={(e) => setJours(e.target.value)} />
          </div>
        </div>
      )}
      {type === 'liste' && (
        <div className="rangee">
          <div className="champ">
            <label htmlFor="fichier">Fichier de la liste (CSV ou texte)</label>
            <input id="fichier" name="fichier" type="file" accept=".csv,.txt,text/csv,text/plain" className="saisie" required />
          </div>
        </div>
      )}

      {type === 'similaire' && (
        <div className="rangee">
          <div className="champ">
            <label htmlFor="origine">À partir de l’audience</label>
            <select id="origine" name="origine" className="choix" defaultValue={v.origine ?? ''} key={compte} required>
              <option value="" disabled>
                {origines.length ? 'Choisir' : 'Aucune audience sur ce compte'}
              </option>
              {origines.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nom}
                </option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor="pays">Pays</label>
            <select id="pays" name="pays" className="choix" defaultValue={v.pays ?? 'DZ'}>
              <option value="DZ">Algérie</option>
              <option value="FR">France</option>
              <option value="TN">Tunisie</option>
              <option value="MA">Maroc</option>
            </select>
          </div>
          <Champ id="pourcent" label="Taille" unite="% du pays" taille="court" droite inputMode="numeric" defaultValue={v.pourcent ?? '1'} required />
        </div>
      )}

      <div className="rangee">
        <Champ id="nom" label="Nom" maxLength={120} placeholder="Visiteurs du site, 30 jours" defaultValue={v.nom ?? ''} required />
      </div>
      <div className="rangee">
        <div className="champ">
          <label htmlFor="client">Client</label>
          <select id="client" name="client" className="choix" defaultValue={v.client ?? p.client}>
            <option value="">À rattacher plus tard</option>
            {p.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
        </div>
      </div>
      {type === 'liste' && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Une valeur par cellule : numéros de téléphone ou e-mails. Ils partent chiffrés chez Meta, et Rubis ne garde pas le fichier.</span>
        </p>
      )}
      {type === 'site' && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>La première audience de visiteurs du site d’un compte demande d’accepter les conditions de Meta dans le gestionnaire de publicités. C’est toi qui le fais, une fois par compte.</span>
        </p>
      )}
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href="/mes-informations/meta/audiences" className={classeBouton()}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours || p.comptes.length === 0}>
          <Icone nom="coche" />
          Créer l’audience
        </button>
      </div>
    </form>
  )
}
