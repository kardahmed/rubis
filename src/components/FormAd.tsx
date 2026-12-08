'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerAd, supprimerDuPlan } from '@/app/(app)/ads/actions'
import { CREATIFS, LIENS, nomAd, utmAd } from '@/lib/ads'
import { CTAS } from '@/lib/meta'
import type { Ad, Campagne, MediaMeta } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { BibliothequeMeta } from './BibliothequeMeta'
import { Televerser } from './Televerser'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

type Props = { campagne: Campagne; clientId: string; ad?: Ad; adsetInitial?: string; retour: string; apres?: string }

function Formulaire({ campagne, clientId, ad, adsetInitial, retour, apres }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerAd, {})
  const [adsetId, setAdsetId] = useState(ad?.adset_id ?? adsetInitial ?? campagne.adsets[0]?.id ?? '')
  const [type, setType] = useState<string>(ad?.lien_type ?? 'site')
  const [drive, setDrive] = useState<string>(etat.valeurs?.drive_url ?? ad?.drive_url ?? '')
  const [media, setMedia] = useState<MediaMeta | null>(ad?.meta_media ?? null)
  const adset = campagne.adsets.find((a) => a.id === adsetId)
  // Place de l'ad dans son ad set : la sienne, ou la suivante.
  const ordre = ad && ad.adset_id === adsetId ? ad.ordre : Math.max(0, ...(adset?.ads ?? []).map((a) => a.ordre)) + 1
  const utm = adset ? utmAd(campagne.plateforme, campagne.nom, adset.ordre, ordre) : null
  return (
    <>
      <div>
        <h1>{ad ? 'Modifier l’ad' : 'Ajouter un ad'}</h1>
        <p className="sous" style={{ overflowWrap: 'anywhere' }}>
          {adset ? nomAd(campagne.nom, adset.ordre, ordre) : campagne.nom}
        </p>
      </div>
      <form action={action}>
        {apres && <input type="hidden" name="apres" value={apres} />}
        <input type="hidden" name="campagne_id" value={campagne.id} />
        {ad && <input type="hidden" name="id" value={ad.id} />}
        <div className="rangee">
          <div className="champ">
            <label htmlFor="adset_id">Ad set</label>
            <select id="adset_id" name="adset_id" className="choix" value={adsetId} onChange={(e) => setAdsetId(e.target.value)} required>
              {campagne.adsets.map((a) => (
                <option key={a.id} value={a.id}>
                  Ad set {a.ordre}
                  {a.ciblage ? ` : ${a.ciblage}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        {/* Le créatif : un fichier envoyé dans Drive, ou un média ou une publication pris dans Meta. */}
        {!media && <Televerser id="drive_url" nom="drive_url" valeur={drive} surChange={setDrive} client={clientId} libelle={adset ? nomAd(campagne.nom, adset.ordre, ordre) : campagne.nom} />}
        {campagne.plateforme === 'Meta' && !drive && (
          <>
            {!media && <p className="petit">Ou prends un visuel déjà chez Meta, ou une publication existante :</p>}
            <BibliothequeMeta campagneId={campagne.id} valeur={media} surChoix={setMedia} />
          </>
        )}
        <div className="champ">
          <label htmlFor="texte">Texte de la pub</label>
          <textarea id="texte" name="texte" className="saisie" rows={5} maxLength={2000} placeholder="Le texte au-dessus du visuel" defaultValue={etat.valeurs?.texte ?? ad?.texte ?? ''} />
        </div>
        <div className="rangee">
          <Champ id="titre" label="Titre" maxLength={255} placeholder="Le titre sous le visuel" defaultValue={etat.valeurs?.titre ?? ad?.titre ?? ''} />
          {campagne.plateforme === 'Meta' && (
            <div className="champ moyen">
              <label htmlFor="cta">Bouton d’action</label>
              <select id="cta" name="cta" className="choix" defaultValue={etat.valeurs?.cta ?? ad?.cta ?? ''}>
                {CTAS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {campagne.plateforme === 'Meta' && (
          <Segment nom="format" label="Format" options={[['unique', 'Image ou vidéo unique'], ['carrousel', 'Carrousel (2 à 10 images du dossier)']]} valeur={etat.valeurs?.format ?? ad?.format ?? 'unique'} />
        )}
        <Segment nom="creatif" label="Statut du créatif" options={CREATIFS} valeur={etat.valeurs?.creatif ?? ad?.creatif ?? 'afournir'} />
        <Segment nom="lien_type" label="Lien de destination" options={LIENS} valeur={type} surChoix={setType} />
        {type !== 'aucun' && (
          <div className="rangee">
            <Champ
              key={type === 'appel' ? 'numero' : 'lien'}
              id="lien_url"
              label={type === 'whatsapp' ? 'Lien WhatsApp' : type === 'site' ? 'Adresse du site' : type === 'appel' ? 'Numéro à appeler' : 'Lien'}
              type={type === 'appel' ? 'tel' : 'url'}
              maxLength={500}
              placeholder={type === 'whatsapp' ? 'https://wa.me/213550000000' : type === 'appel' ? '+213 550 00 00 00' : 'https://exemple.com'}
              defaultValue={etat.valeurs?.lien_url ?? ad?.lien_url ?? ''}
              required
            />
          </div>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span style={{ overflowWrap: 'anywhere' }}>
            {type === 'site' && utm
              ? `UTM remplis tout seuls : ${utm.source}, ${utm.medium}, ${utm.campaign}, ${utm.content}.`
              : type === 'aucun'
                ? 'Pas de lien : les interactions se font sur la publication. Pas d’UTM.'
                : type === 'appel'
                  ? 'Pas d’UTM : la pub fait appeler ce numéro.'
                  : `Pas d’UTM : la destination n’est pas un site web.`}
          </span>
        </p>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Une campagne ne se lance pas sans créatif validé.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={apres ?? retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            {ad ? 'Enregistrer l’ad' : 'Ajouter l’ad'}
          </button>
        </div>
      </form>
      {ad && campagne.etat === 'alancer' && (
        <form action={supprimerDuPlan}>
          {apres && <input type="hidden" name="apres" value={apres.replace(/&(adset|ad)=[^&]*/g, '')} />}
          <input type="hidden" name="campagne_id" value={campagne.id} />
          <input type="hidden" name="ad_id" value={ad.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cet ad
          </button>
        </form>
      )}
    </>
  )
}

export function FormAd(props: Props) {
  if (props.ad) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
