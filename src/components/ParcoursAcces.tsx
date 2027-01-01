'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { avancer, direAdmin, direIntrouvable, donnerComptes, envoyerCapture, fixerAppel, sansPixel, verifierPartage, type Retour, type Vu } from '@/app/acces/actions'
import { ETAPES, etapeDe, fini, nomElement, quandCourt } from '@/lib/acces-clients'
import { reduire } from '@/lib/image'
import { Copier } from './Copier'
import { Pastille } from './pastilles'
import { Icone, Message, classeBouton, type NomIcone } from './ui'

// Le parcours du client (maquette validée le 01/01/2027) : une seule chose à faire par écran, sur son téléphone. Rubis
// retient où il en est : le lien reprend au même endroit.

// Les bonnes pages de Meta, relevées le 01/01/2027.
const CHEZ_META = 'https://business.facebook.com/latest/settings'
const DEMANDES = `${CHEZ_META}/requests`
const PARTENAIRES = `${CHEZ_META}/partners`
const COMPTES = `${CHEZ_META}/ad_accounts`
const CREER_BM = 'https://business.facebook.com/overview'
const SITES: Record<string, string> = {
  TikTok: 'https://business.tiktok.com/',
  'Google Ads': 'https://ads.google.com/aw/accountaccess/managers',
  Snapchat: 'https://business.snapchat.com/',
  LinkedIn: 'https://www.linkedin.com/campaignmanager/',
  YouTube: 'https://ads.google.com/aw/accountaccess/managers',
}
const ICONES: Record<string, NomIcone> = { Meta: 'megaphone', TikTok: 'image', 'Google Ads': 'recherche', Snapchat: 'image', LinkedIn: 'personne', YouTube: 'image' }

type Consigne = { id: string; etapes: { avant: string; identifiant: boolean; apres: string }[] }
type Aide = '' | 'menu' | 'admin' | 'erreur' | 'appel'
type Props = {
  jeton: string
  agence: string
  client: string
  depart: { etape: string; bm: '' | 'oui' | 'non'; envoyees: string[]; appel: string | null; bmNom: string }
  depuis: Vu[]
  bm: string
  consignes: Record<string, Consigne>
  creneaux: { le: string; label: string }[]
  whatsapp: string | null
  espace: boolean
}

const Carte = ({ titre, detail, icone, fin, surClic }: { titre: string; detail?: string; icone?: NomIcone; fin?: ReactNode; surClic?: () => void }) => {
  const dedans = (
    <>
      {icone && (
        <span className="ac-ic">
          <Icone nom={icone} taille={17} />
        </span>
      )}
      <span className="deux-lignes ac-texte">
        <span className="fort">{titre}</span>
        {detail && <span className="petit">{detail}</span>}
      </span>
      {fin ?? (surClic ? <Icone nom="droite" taille={16} /> : null)}
    </>
  )
  return surClic ? (
    <button type="button" className="ac-carte" onClick={surClic}>
      {dedans}
    </button>
  ) : (
    <div className="ac-carte">{dedans}</div>
  )
}
const Choix = ({ nom, titre, detail, valeur, choisi, surChoix }: { nom: string; titre: string; detail?: string; valeur: string; choisi: string; surChoix: (v: string) => void }) => (
  <label className="ac-carte">
    <span className="deux-lignes ac-texte">
      <span className="fort">{titre}</span>
      {detail && <span className="petit">{detail}</span>}
    </span>
    <input type="radio" name={nom} value={valeur} checked={choisi === valeur} onChange={() => surChoix(valeur)} />
  </label>
)
const Etapes = ({ l }: { l: ReactNode[] }) => (
  <ol className="ac-schema">
    {l.map((x, i) => (
      <li key={i}>{x}</li>
    ))}
  </ol>
)
const Gros = ({ children, principal, surClic, href, attente }: { children: ReactNode; principal?: boolean; surClic?: () => void; href?: string; attente?: boolean }) =>
  href ? (
    <a className={classeBouton(principal ? 'principal' : 'secondaire', 'ac-gros')} href={href} target="_blank" rel="noopener noreferrer" onClick={surClic}>
      {children}
    </a>
  ) : (
    <button type="button" className={classeBouton(principal ? 'principal' : 'secondaire', 'ac-gros')} onClick={surClic} disabled={attente}>
      {children}
    </button>
  )
const Etat = ({ e }: { e: Vu }) =>
  e.recu_le ? (
    <Pastille genre="ok" icone="coche">
      Reçu
    </Pastille>
  ) : e.sans ? (
    <Pastille genre="discret" icone="croix">
      Pas de pixel
    </Pastille>
  ) : e.fait_le ? (
    <Pastille genre="attention" icone="horloge">
      En attente
    </Pastille>
  ) : (
    <Pastille genre="attention" icone="horloge">
      À faire
    </Pastille>
  )

export function ParcoursAcces({ jeton, agence, client, depart, depuis, bm, consignes, creneaux, whatsapp, espace }: Props) {
  const [elements, setElements] = useState(depuis)
  const [envoyees, setEnvoyees] = useState(depart.envoyees)
  const [bmNom, setBmNom] = useState(depart.bmNom)
  const [etape, setEtape] = useState(depart.etape)
  const [aide, setAide] = useState<Aide>('')
  const [appel, setAppel] = useState(depart.appel)
  const [page, setPage] = useState(depuis.find((e) => e.element === 'page')?.compte ?? '')
  const [compte, setCompte] = useState(depuis.find((e) => e.plateforme === 'Meta' && e.element === 'compte')?.compte ?? '')
  const [numeros, setNumeros] = useState<Record<string, string>>({})
  const [ouTrouver, setOuTrouver] = useState(false)
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [qui, setQui] = useState('Un associé ou un employé')
  const [telephone, setTelephone] = useState('')
  const [horaire, setHoraire] = useState(creneaux[0]?.le ?? '')
  const [enCours, demarrer] = useTransition()
  const corps = useRef<HTMLDivElement>(null)

  // La première ouverture se note depuis son navigateur : l'aperçu que fait WhatsApp d'un lien ne compte pas.
  const note = useRef(false)
  useEffect(() => {
    if (note.current) return
    note.current = true
    avancer({ jeton, etape: depart.etape }).catch(() => undefined)
  }, [jeton, depart.etape])

  const plateformes = [...new Set(elements.map((e) => e.plateforme))]
  const de = (p: string) => elements.filter((e) => e.plateforme === p)
  const reste = (p: string) => de(p).filter((e) => !fini(e))
  const meta = de('Meta')
  const attend = (n: string, l = elements) => l.some((e) => e.plateforme === 'Meta' && e.element === n && !fini(e))

  const aller = (e: string, b?: 'oui' | 'non') => {
    setEtape(e)
    setAide('')
    setErreur('')
    setInfo('')
    corps.current?.scrollIntoView({ block: 'start' })
    avancer({ jeton, etape: e, bm: b }).catch(() => undefined)
  }
  const ouvrirAide = (a: Aide) => {
    setAide(a)
    setErreur('')
    setInfo('')
  }
  // La plateforme d'après, parmi celles qui ont encore quelque chose à donner ; sinon, la fin.
  const suivante = (apres: string, l = elements) => plateformes.slice(plateformes.indexOf(apres) + 1).find((p) => l.some((e) => e.plateforme === p && !fini(e)))
  const continuer = (apres: string, l = elements) => {
    const p = suivante(apres, l)
    aller(!p ? 'fin' : p === 'Meta' ? 'bm' : etapeDe(p))
  }
  const commencer = () => {
    const p = plateformes.find((x) => reste(x).length)
    if (!p) aller('fin')
    else if (p !== 'Meta') aller(etapeDe(p))
    else aller(depart.bm === 'oui' ? apresBm() : 'bm')
  }
  // Meta ne laisse pas Rubis demander un compte pub (01/01/2027) : il se partage, comme le pixel. Seule la page se demande.
  const avecPage = attend('page') || attend('instagram')
  const apresBm = () => (avecPage ? 'comptes' : 'partage')

  const lancer = (f: () => Promise<Retour>, suite: (r: Exclude<Retour, { erreur: string }>) => void) => {
    setErreur('')
    demarrer(async () => {
      try {
        const r = await f()
        if ('erreur' in r) return setErreur(r.erreur)
        setElements(r.elements)
        suite(r)
      } catch {
        setErreur('Ça n’a pas marché. Réessayez.')
      }
    })
  }
  // Ce qu'il reste à partager lui-même : ce que Rubis n'a pas pu demander à Meta.
  const aPartager = (l = elements, parties = envoyees) => l.filter((e) => e.plateforme === 'Meta' && !fini(e) && !parties.includes(e.element) && !(e.element === 'instagram' && parties.includes('page')))
  const demandees = meta.filter((e) => envoyees.includes(e.element) && !fini(e))

  const verifierMeta = (noms: string[], apres: (l: Vu[]) => string) => lancer(() => verifierPartage({ jeton, plateforme: 'Meta', elements: noms }), (r) => aller(apres(r.elements)))

  const nomDe = (e: Vu) => nomElement(e.plateforme, e.element)
  const pasMeta: Record<string, number> = { bm: 1, bm_voir: 1, bm_creer: 1, comptes: 2, compte_creer: 4, demandes: 3, partage: 4, bilan: 4 }
  const pas = aide ? undefined : pasMeta[etape]

  let titre = ''
  let contenu: ReactNode = null
  let bas: ReactNode = null
  const autre = plateformes.find((p) => p !== 'Meta' && etapeDe(p) === etape)

  if (aide === 'menu') {
    titre = 'Qu’est-ce qui vous bloque ?'
    contenu = (
      <>
        <Carte
          titre="Je ne trouve pas la demande"
          surClic={() => {
            setEnvoyees([])
            direIntrouvable({ jeton }).catch(() => undefined)
            aller('partage')
          }}
        />
        <Carte titre="Je ne suis pas administrateur" detail="Envoyer le lien à la bonne personne" surClic={() => ouvrirAide('admin')} />
        <Carte titre="Meta affiche une erreur" detail="Ajouter une capture" surClic={() => ouvrirAide('erreur')} />
        <Carte titre="Je veux le faire avec vous" detail="Choisir un horaire d’appel" surClic={() => ouvrirAide('appel')} />
      </>
    )
    bas = whatsapp && (
      <Gros principal href={`${whatsapp}?text=${encodeURIComponent(`Bonjour, je suis bloqué pour vous donner l’accès à mes comptes (${client}).`)}`}>
        <Icone nom="whatsapp" taille={17} />
        Écrire sur WhatsApp
      </Gros>
    )
  } else if (aide === 'admin') {
    titre = 'Qui gère votre page ?'
    const chiffres = telephone.replace(/[^\d+]/g, '').replace(/^\+|^00/, '').replace(/^0(\d{9})$/, '213$1')
    contenu = (
      <>
        {['Un associé ou un employé', 'Une ancienne agence', 'Je ne sais pas'].map((x) => (
          <Choix key={x} nom="qui" titre={x} valeur={x} choisi={qui} surChoix={setQui} />
        ))}
        {qui !== 'Je ne sais pas' && (
          <div className="champ">
            <label htmlFor="tel">Son numéro WhatsApp</label>
            <input id="tel" className="saisie" type="tel" inputMode="tel" autoComplete="off" placeholder="+213" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
          </div>
        )}
      </>
    )
    bas =
      qui === 'Je ne sais pas' ? (
        <Gros
          principal
          attente={enCours}
          surClic={() => {
            direAdmin({ jeton, qui, telephone: '' }).catch(() => undefined)
            ouvrirAide('appel')
          }}
        >
          Chercher avec mon agence
        </Gros>
      ) : (
        <Gros
          principal
          surClic={() => {
            if (!/^\d{8,15}$/.test(chiffres)) return setErreur('Écrivez son numéro WhatsApp.')
            setErreur('')
            const texte = `Bonjour, pouvez-vous donner l’accès aux comptes de ${client} ? Ce lien guide étape par étape : ${window.location.origin}/acces/${jeton}`
            window.open(`https://wa.me/${chiffres}?text=${encodeURIComponent(texte)}`, '_blank', 'noopener')
            direAdmin({ jeton, qui, telephone }).catch(() => undefined)
            setInfo('Envoyez le message dans WhatsApp : cette personne continue avec le même lien.')
          }}
        >
          Envoyer le lien
        </Gros>
      )
  } else if (aide === 'erreur') {
    titre = 'Meta affiche une erreur'
    contenu = info ? null : (
      <form
        id="capture"
        className="pile"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget).get('capture')
          if (!(f instanceof File) || !f.size) return setErreur('Choisissez une image.')
          setErreur('')
          demarrer(async () => {
            try {
              const d = new FormData()
              d.set('jeton', jeton)
              d.set('capture', await reduire(f, 1600, 'image/jpeg'))
              const r = await envoyerCapture(d)
              if (r.erreur) setErreur(r.erreur)
              else setInfo('Votre agence a reçu la capture. Elle revient vers vous.')
            } catch {
              setErreur('L’image n’est pas partie. Réessayez.')
            }
          })
        }}
      >
        <div className="champ">
          <label htmlFor="image">Capture de l’écran</label>
          <input id="image" name="capture" type="file" accept="image/*" className="saisie" />
        </div>
      </form>
    )
    bas = info ? (
      <Gros surClic={() => ouvrirAide('')}>Revenir aux étapes</Gros>
    ) : (
      <button type="submit" form="capture" className={classeBouton('principal', 'ac-gros')} disabled={enCours}>
        {enCours ? 'Envoi…' : 'Envoyer la capture'}
      </button>
    )
  } else if (aide === 'appel') {
    titre = appel ? 'Votre appel est noté' : 'On le fait ensemble'
    contenu = appel ? (
      <Carte icone="calendrier" titre={`Le ${quandCourt(appel)}`} detail="15 minutes" />
    ) : (
      creneaux.map((c) => <Choix key={c.le} nom="horaire" titre={c.label} detail="15 minutes" valeur={c.le} choisi={horaire} surChoix={setHoraire} />)
    )
    bas = appel ? (
      <>
        <Gros principal surClic={() => ouvrirAide('')}>
          Revenir aux étapes
        </Gros>
        <Gros surClic={() => setAppel(null)}>Changer l’horaire</Gros>
      </>
    ) : (
      <Gros
        principal
        attente={enCours || !horaire}
        surClic={() =>
          demarrer(async () => {
            const r = await fixerAppel({ jeton, le: horaire }).catch(() => ({ erreur: 'Ça n’a pas marché. Réessayez.' }))
            if (r.erreur) setErreur(r.erreur)
            else {
              setErreur('')
              setAppel(horaire)
            }
          })
        }
      >
        Confirmer l’appel
      </Gros>
    )
  } else if (etape === 'bm') {
    titre = 'Avez-vous un Business Manager ?'
    contenu = (
      <>
        <Carte titre="Oui" surClic={() => aller(apresBm(), 'oui')} />
        <Carte titre="Non" detail="On le crée ensemble" surClic={() => aller('bm_creer', 'non')} />
        <Carte titre="Je ne sais pas" detail="On vérifie avec vous" surClic={() => aller('bm_voir')} />
      </>
    )
  } else if (etape === 'bm_voir') {
    titre = 'Voyons si vous en avez un'
    contenu = <Etapes l={['Ouvrez Meta avec le bouton ci-dessous', 'Connectez-vous avec votre compte Facebook', 'Si le nom de votre entreprise s’affiche en haut, vous en avez un']} />
    bas = (
      <>
        <Gros principal href={`${CHEZ_META}/info`}>
          Ouvrir Meta
        </Gros>
        <Gros surClic={() => aller(apresBm(), 'oui')}>J’en ai un</Gros>
        <Gros surClic={() => aller('bm_creer', 'non')}>Je n’en ai pas</Gros>
      </>
    )
  } else if (etape === 'bm_creer') {
    titre = 'Créons votre Business Manager'
    contenu = (
      <>
        <Etapes l={['Mettez le nom de votre entreprise', 'Mettez votre nom et votre e-mail', 'Ouvrez l’e-mail de Meta et confirmez']} />
        <button type="button" className={`${classeBouton()} ac-petit`} onClick={() => ouvrirAide('appel')}>
          <Icone nom="bulle" taille={16} />
          Le faire avec mon agence
        </button>
      </>
    )
    bas = (
      <>
        <Gros principal href={CREER_BM}>
          Créer le mien chez Meta
        </Gros>
        <Gros surClic={() => aller(apresBm(), 'oui')}>C’est fait</Gros>
      </>
    )
  } else if (etape === 'comptes' && avecPage) {
    titre = 'Votre page Facebook'
    contenu = (
      <>
        {avecPage && (
          <div className="champ">
            <label htmlFor="page">Lien de votre page Facebook</label>
            <input id="page" className="saisie" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="facebook.com/votrepage" value={page} onChange={(e) => setPage(e.target.value)} />
          </div>
        )}
      </>
    )
    bas = (
      <Gros
        principal
        attente={enCours}
        surClic={() =>
          lancer(
            () => donnerComptes({ jeton, page }),
            (r) => {
              const parties = r.envoyees ?? []
              setEnvoyees(parties)
              if (r.bmNom) setBmNom(r.bmNom)
              aller(r.elements.some((e) => e.plateforme === 'Meta' && !fini(e) && parties.includes(e.element)) ? 'demandes' : 'partage')
            },
          )
        }
      >
        {enCours ? 'Envoi…' : 'Envoyer la demande'}
      </Gros>
    )
  } else if (etape === 'compte_creer') {
    titre = 'Créons votre compte pub'
    contenu = (
      <>
        <Etapes l={['Touchez « Ajouter », puis « Créer »', 'Donnez-lui le nom de votre entreprise', 'Choisissez la devise et le fuseau horaire']} />
        <Carte titre="Devise" detail="Ne se change plus ensuite" fin={<b>Dollar</b>} />
        <Carte titre="Fuseau horaire" fin={<b>Alger</b>} />
      </>
    )
    bas = (
      <>
        <Gros principal href={COMPTES}>
          Ouvrir Meta au bon endroit
        </Gros>
        <Gros surClic={() => aller('partage')}>C’est fait</Gros>
      </>
    )
  } else if (etape === 'demandes' && demandees.length) {
    titre = demandees.length > 1 ? `Acceptez les ${demandees.length} demandes` : 'Acceptez la demande'
    contenu = (
      <>
        {demandees.map((e) => (
          <Carte key={e.element} icone={e.element === 'page' ? 'image' : 'portefeuille'} titre={e.element === 'page' ? e.nom || 'Page Facebook' : nomDe(e)} detail={e.element === 'page' ? 'Publier, pub' : 'Créer les pubs'} fin={<Pastille genre="attention" icone="horloge">À faire</Pastille>} />
        ))}
        <Etapes l={['Ouvrez « Demandes »', `Touchez la demande de « ${bmNom || agence} »`, 'Touchez « Approuver »']} />
      </>
    )
    bas = (
      <>
        <Gros principal href={DEMANDES}>
          Ouvrir mes demandes
        </Gros>
        <Gros attente={enCours} surClic={() => verifierMeta(demandees.map((e) => e.element), (l) => (aPartager(l).length ? 'partage' : 'bilan'))}>
          {enCours ? 'Vérification…' : 'C’est fait, vérifier'}
        </Gros>
      </>
    )
  } else if (['partage', 'demandes', 'comptes'].includes(etape) && aPartager().length) {
    const a = aPartager()
    const avecCompte = a.some((e) => e.element === 'compte')
    const seulPixel = a.length === 1 && a[0].element === 'pixel'
    titre = seulPixel ? 'Partagez votre pixel' : 'Partagez avec votre agence'
    contenu = (
      <>
        {bm ? (
          <div className="champ">
            <label htmlFor="bm">Numéro de votre agence</label>
            <div className="ac-rang plein">
              <input id="bm" className="saisie" readOnly value={bm} onFocus={(e) => e.currentTarget.select()} />
              <Copier texte={bm} label="Copier" bouton />
            </div>
          </div>
        ) : null}
        <Etapes
          l={[
            'Touchez « Ajouter », puis « Donner accès à vos ressources à un partenaire »',
            'Collez le numéro',
            seulPixel ? 'Cochez votre pixel, puis enregistrez' : `Cochez ${a.map((e) => ({ page: 'votre page', instagram: 'votre Instagram', compte: 'votre compte pub', pixel: 'votre pixel', chaine: 'votre chaîne' })[e.element]).join(', ')}, puis enregistrez`,
          ]}
        />
        {avecCompte && (
          <>
            <div className="champ">
              <label htmlFor="compte">Numéro de votre compte pub</label>
              <input id="compte" className="saisie" inputMode="numeric" placeholder="Chiffres seulement" value={compte} onChange={(e) => setCompte(e.target.value)} />
            </div>
            <div className="ac-rang">
              <button type="button" className={classeBouton('secondaire', 'petit')} onClick={() => setOuTrouver(!ouTrouver)} aria-expanded={ouTrouver}>
                <Icone nom="oeil" taille={15} />
                Où le trouver ?
              </button>
              <button type="button" className={classeBouton('secondaire', 'petit')} onClick={() => aller('compte_creer')}>
                Je n’en ai pas
              </button>
            </div>
            {ouTrouver && (
              <Etapes
                l={[
                  <a key="a" href={COMPTES} target="_blank" rel="noopener noreferrer" className="lien-rouge">
                    Ouvrez vos comptes publicitaires
                  </a>,
                  'Touchez votre compte',
                  'Copiez le numéro après « ID »',
                ]}
              />
            )}
          </>
        )}
        {attend('pixel') && (
          <button
            type="button"
            className={`${classeBouton()} ac-petit`}
            disabled={enCours}
            onClick={() =>
              lancer(
                () => sansPixel({ jeton, plateforme: 'Meta' }),
                (r) => {
                  if (!aPartager(r.elements).length) aller('bilan')
                },
              )
            }
          >
            Je n’ai pas de pixel
          </button>
        )}
      </>
    )
    bas = (
      <>
        <Gros principal href={PARTENAIRES}>
          Ouvrir les partenaires
        </Gros>
        <Gros attente={enCours} surClic={() => {
            if (avecCompte && !compte.trim()) return setErreur('Écrivez le numéro de votre compte pub.')
            lancer(() => verifierPartage({ jeton, plateforme: 'Meta', elements: a.map((e) => e.element), compte: avecCompte ? compte : undefined }), () => aller('bilan'))
          }}>
          {enCours ? 'Vérification…' : 'C’est fait, vérifier'}
        </Gros>
      </>
    )
  } else if (['bilan', 'partage', 'demandes', 'comptes'].includes(etape) && meta.length) {
    const utiles = meta.filter((e) => !e.sans)
    const recus = utiles.filter((e) => e.recu_le).length
    const p = suivante('Meta')
    titre = `Meta : ${recus} accès sur ${utiles.length}`
    contenu = meta.map((e) => (
      <Carte
        key={e.element}
        titre={nomDe(e)}
        detail={fini(e) ? undefined : 'Pas encore reçu'}
        fin={
          fini(e) ? (
            <Etat e={e} />
          ) : (
            <button type="button" className={classeBouton('secondaire', 'petit')} onClick={() => aller(envoyees.includes(e.element) ? 'demandes' : !e.compte && ['page', 'instagram'].includes(e.element) ? 'comptes' : 'partage')}>
              Reprendre
            </button>
          )
        }
      />
    ))
    bas = (
      <>
        <Gros principal surClic={() => continuer('Meta')}>
          {p ? `Continuer avec ${p}` : 'Terminer'}
        </Gros>
        {reste('Meta').length > 0 && (
          <Gros attente={enCours} surClic={() => lancer(() => verifierPartage({ jeton, plateforme: 'Meta', elements: [] }), () => undefined)}>
            {enCours ? 'Vérification…' : 'Vérifier encore'}
          </Gros>
        )}
      </>
    )
  } else if (autre) {
    const c = consignes[autre]
    const compteAutre = de(autre).find((e) => e.element === 'compte')
    titre = `Partagez ${autre}`
    contenu = (
      <>
        {compteAutre && !fini(compteAutre) && (
          <div className="champ">
            <label htmlFor="numero">Numéro de votre compte {autre === 'Google Ads' ? 'Google Ads' : 'pub'}</label>
            <input id="numero" className="saisie" inputMode="numeric" placeholder="Chiffres seulement" value={numeros[autre] ?? compteAutre.compte} onChange={(e) => setNumeros({ ...numeros, [autre]: e.target.value })} />
          </div>
        )}
        {c?.id && (
          <div className="champ">
            <label htmlFor="partenaire">Numéro de votre agence</label>
            <div className="ac-rang plein">
              <input id="partenaire" className="saisie" readOnly value={c.id} onFocus={(e) => e.currentTarget.select()} />
              <Copier texte={c.id} label="Copier" bouton />
            </div>
          </div>
        )}
        <Etapes l={(c?.etapes ?? []).map((e) => `${e.avant}${e.identifiant ? (c.id ? ` ${c.id}` : ' (votre agence vous l’envoie)') : ''}${e.apres ? ` ${e.apres}` : ''}`)} />
        {de(autre).some((e) => e.element === 'pixel' && !fini(e)) && (
          <button type="button" className={`${classeBouton()} ac-petit`} disabled={enCours} onClick={() => lancer(() => sansPixel({ jeton, plateforme: autre }), () => undefined)}>
            Je n’ai pas de pixel
          </button>
        )}
      </>
    )
    bas = (
      <>
        <Gros principal href={SITES[autre]}>
          Ouvrir {autre === 'YouTube' ? 'Google Ads' : autre}
        </Gros>
        <Gros
          attente={enCours}
          surClic={() => {
            const numero = numeros[autre] ?? compteAutre?.compte ?? ''
            if (compteAutre && !fini(compteAutre) && !numero.trim()) return setErreur('Écrivez le numéro de votre compte.')
            lancer(
              () => verifierPartage({ jeton, plateforme: autre, elements: reste(autre).map((e) => e.element), compte: compteAutre && !fini(compteAutre) ? numero : undefined }),
              (r) => continuer(autre, r.elements),
            )
          }}
        >
          {enCours ? 'Vérification…' : 'C’est fait'}
        </Gros>
      </>
    )
  } else if (etape === 'fin') {
    const pret = elements.every(fini)
    const attente = elements.every((e) => fini(e) || e.fait_le)
    titre = pret ? 'Tout est prêt' : attente ? 'Merci, votre agence vérifie' : 'Il reste quelques accès'
    contenu = (
      <>
        {attente && (
          <div className="ac-fini">
            <span>
              <Icone nom="coche" taille={34} />
            </span>
          </div>
        )}
        {plateformes.map((p) => {
          const siens = de(p).filter((e) => !e.sans)
          const recus = siens.filter((e) => e.recu_le).length
          return (
            <Carte
              key={p}
              titre={p}
              detail={recus === siens.length ? `${recus} accès` : `${recus} sur ${siens.length}`}
              fin={
                de(p).every(fini) ? (
                  <Pastille genre="ok" icone="coche">
                    Reçu
                  </Pastille>
                ) : reste(p).every((e) => e.fait_le) ? (
                  <Pastille genre="attention" icone="horloge">
                    En attente
                  </Pastille>
                ) : (
                  <button type="button" className={classeBouton('secondaire', 'petit')} onClick={() => aller(p === 'Meta' ? 'bilan' : etapeDe(p))}>
                    Reprendre
                  </button>
                )
              }
            />
          )
        })}
      </>
    )
    bas = espace && (
      <Link className={classeBouton('principal', 'ac-gros')} href="/espace" prefetch={false}>
        Ouvrir mon espace
      </Link>
    )
  } else {
    titre = 'Donnez l’accès à votre agence'
    contenu = (
      <>
        {plateformes.map((p) => (
          <Carte key={p} icone={ICONES[p]} titre={p} detail={de(p).map((e) => (p === 'Meta' && e.element === 'page' ? 'Page' : nomDe(e))).join(', ')} fin={de(p).every(fini) ? <Etat e={de(p).find((e) => e.recu_le) ?? de(p)[0]} /> : undefined} />
        ))}
        <p className="ac-note">
          <Icone nom="coche" taille={16} />
          Vous restez propriétaire de vos comptes
        </p>
        <p className="ac-note">
          <Icone nom="coche" taille={16} />
          Aucun mot de passe demandé
        </p>
      </>
    )
    bas = (
      <Gros principal surClic={commencer}>
        Commencer
      </Gros>
    )
  }

  return (
    <div className="ac-tel" ref={corps} data-etape={ETAPES[etape] ? etape : 'accueil'}>
      <header className="ac-haut">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icone-192.png" alt="" width={32} height={32} />
        <span className="deux-lignes ac-texte">
          <span className="fort">{agence}</span>
          <span className="petit">{client}</span>
        </span>
        <button type="button" className="ac-aide controle" onClick={() => ouvrirAide(aide === '' ? 'menu' : aide === 'menu' ? '' : 'menu')}>
          <Icone nom={aide ? 'gauche' : 'bulle'} taille={15} />
          {aide ? 'Retour' : 'Aide'}
        </button>
      </header>
      {pas !== undefined && (
        <div className="ac-pas" role="img" aria-label={`Étape ${pas} sur 4`}>
          {[1, 2, 3, 4].map((x) => (
            <i key={x} className={x <= pas ? 'fait' : undefined} />
          ))}
        </div>
      )}
      <div className="ac-corps">
        <h1>{titre}</h1>
        {contenu}
        {erreur && <Message genre="erreur">{erreur}</Message>}
        {info && <Message genre="ok">{info}</Message>}
      </div>
      {bas && <div className="ac-bas">{bas}</div>}
    </div>
  )
}
