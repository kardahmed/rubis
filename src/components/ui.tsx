import Image from 'next/image'
import Link from 'next/link'
import type { InputHTMLAttributes, ReactNode } from 'react'

// Icônes de la charte : trait de 1,75 px sur une grille de 24 px, bouts et angles arrondis, sans aplat.
const ICONES = {
  clients: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />
    </>
  ),
  services: (
    <>
      <path d="M3 12V4h8l10 10-8 8z" />
      <circle cx="7.5" cy="8.5" r="1.3" />
    </>
  ),
  personne: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  sortie: <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10" />,
  plus: <path d="M12 5v14M5 12h14" />,
  // Un sceau : ce que la plateforme écrit elle-même (les connaissances de Nigrou).
  sceau: (
    <>
      <circle cx="12" cy="9.5" r="5.5" />
      <path d="M8.6 13.9L7 21l5-2.7 5 2.7-1.6-7.1" />
    </>
  ),
  recherche: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  coche: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  alerte: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 17.2v.3" />
    </>
  ),
  crayon: <path d="M4 20l1-4L16.5 4.5l3 3L8 19z" />,
  croix: <path d="M6 6l12 12M18 6L6 18" />,
  tableau: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  devis: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </>
  ),
  facture: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  cycle: (
    <>
      <path d="M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3" />
      <path d="M4 4v4h4M20 20v-4h-4" />
    </>
  ),
  carte: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 10h19M6.5 15h4" />
    </>
  ),
  banque: <path d="M12 3l9 5H3zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18" />,
  dossier: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  // Une main qui tend des pièces : les prêts.
  main: (
    <>
      <path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17" />
      <path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9" />
      <path d="m2 16 6 6" />
      <circle cx="16" cy="9" r="2.9" />
      <circle cx="6" cy="5" r="3" />
    </>
  ),
  portefeuille: (
    <>
      <path d="M18 7V5.5A1.5 1.5 0 0 0 16.5 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H5" />
      <path d="M16.5 13.5h.01" />
    </>
  ),
  telecharger: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  oeil: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  televerser: <path d="M12 20V9M7 13l5-5 5 5M5 4h14" />,
  horloge: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  demi: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17M12 8h7.5M12 12h8.5M12 16h7.5" />
    </>
  ),
  envoi: <path d="M21 3L10 14M21 3l-7 18-4-7-7-4z" />,
  bulle: <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  megaphone: (
    <>
      <path d="M4 10v4h3l8 4V6l-8 4H4z" />
      <path d="M18.5 9.5a3.5 3.5 0 0 1 0 5" />
      <path d="M8 14v4.5h2.5" />
    </>
  ),
  calendrier: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  scan: <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16" />,
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M20.5 15.5l-5-5-8.5 8.5" />
    </>
  ),
  reglages: (
    <>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.2 13.6a7.4 7.4 0 0 0 0-3.2l2-1.5-2-3.4-2.3 1a7.4 7.4 0 0 0-2.7-1.6L13.8 2.5h-3.6l-.4 2.4a7.4 7.4 0 0 0-2.7 1.6l-2.3-1-2 3.4 2 1.5a7.4 7.4 0 0 0 0 3.2l-2 1.5 2 3.4 2.3-1a7.4 7.4 0 0 0 2.7 1.6l.4 2.4h3.6l.4-2.4a7.4 7.4 0 0 0 2.7-1.6l2.3 1 2-3.4z" />
    </>
  ),
  droite: <path d="M9 6l6 6-6 6" />,
  gauche: <path d="M15 6l-6 6 6 6" />,
  corbeille: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  cloche: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>
  ),
  copier: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </>
  ),
  cadenas: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  // Planning : un calendrier coché. Lien et trombone : les détails d'une page de projet.
  planning: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17M9 15.2l2.1 2.1 4-4" />
    </>
  ),
  lien: <path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.4 1.4M14 10.5a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.4-1.4" />,
  trombone: <path d="M20.5 11.5l-8.3 8.3a5.3 5.3 0 0 1-7.5-7.5l8.3-8.3a3.5 3.5 0 0 1 5 5l-8.3 8.3a1.8 1.8 0 0 1-2.5-2.5l7.7-7.7" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 7.8v.3" />
    </>
  ),
  // L'accueil de l'espace client, et « Écrire à l'agence » sur WhatsApp (maquette validée le 21/12/2026).
  maison: (
    <>
      <path d="M3.5 11 12 4l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M10 20v-5.5h4V20" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M4 20l1.3-3.9A8.2 8.2 0 1 1 8.2 19z" />
      <path d="M9.2 8.4c.3-.5.8-.5 1.1 0l.6 1.3c.1.3 0 .6-.2.8l-.5.5c.4 1 1.3 1.9 2.3 2.3l.5-.5c.2-.2.5-.3.8-.2l1.3.6c.5.2.5.8 0 1.1-.6.5-1.4.7-2.2.4a6.4 6.4 0 0 1-3.9-3.9c-.3-.8-.1-1.6.2-2.4z" />
    </>
  ),
} as const

export type NomIcone = keyof typeof ICONES

export function Icone({ nom, taille = 18 }: { nom: NomIcone; taille?: number }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flex: 'none' }}
    >
      {ICONES[nom]}
    </svg>
  )
}

// Logo horizontal : monogramme en verre de côté C, nom en 700 à 54 % de C, placé à C / 4.
export function Logo({ href = '/tableau-de-bord', grand = false }: { href?: string; grand?: boolean }) {
  const cote = grand ? 48 : 36
  return (
    <Link href={href} className={grand ? 'logo grand' : 'logo'}>
      <Image src="/logo-rubis.png" alt="" width={cote} height={cote} priority />
      Rubis
    </Link>
  )
}

export type Genre = 'principal' | 'secondaire' | 'action' | 'nu'

// Principal : Rouge soutenu, texte blanc. Secondaire et action : verre Remplissage.
export const classeBouton = (genre: Genre = 'secondaire', extra = '') =>
  [
    'btn',
    genre === 'principal' ? 'principal' : genre === 'nu' ? 'nu' : genre === 'action' ? 'controle action' : 'controle',
    extra,
  ]
    .filter(Boolean)
    .join(' ')

export function LienBouton({
  href,
  genre,
  icone,
  children,
}: {
  href: string
  genre?: Genre
  icone?: NomIcone
  children: ReactNode
}) {
  return (
    <Link href={href} className={classeBouton(genre)}>
      {icone && <Icone nom={icone} />}
      {children}
    </Link>
  )
}

export function Entete({
  titre,
  etiquette,
  sous,
  actions,
  retour,
}: {
  titre: ReactNode
  etiquette?: ReactNode
  sous?: ReactNode
  actions?: ReactNode
  retour?: { href: string; label: string }
}) {
  return (
    <>
      {retour && (
        <Link href={retour.href} className="retour">
          <Icone nom="gauche" />
          {retour.label}
        </Link>
      )}
      <header className="entete">
        <div className="entete-titre">
          <div className="ligne">
            <h1>{titre}</h1>
            {etiquette}
          </div>
          {sous && <p className="sous">{sous}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
    </>
  )
}

type PropsChamp = {
  id: string
  label: string
  taille?: 'plein' | 'moyen' | 'court'
  droite?: boolean
  unite?: string
  // Champ rempli par un scan : une marque « Scan » le signale à côté du libellé.
  scan?: boolean
  // Champ de montant : en quittant le champ, il s'écrit « 500 000.00 ».
  montant?: boolean
} & InputHTMLAttributes<HTMLInputElement>

// Champ de saisie : libellé au-dessus, fond blanc, bord de 1 px. Avec `unite`, l'unité (%, jours) s'affiche dans le champ.
export function Champ({ id, label, taille, droite, unite, scan, montant, ...props }: PropsChamp) {
  const saisie = <input id={id} name={id} className={droite ? 'droite' : undefined} data-montant={montant ? '' : undefined} {...props} {...(montant ? { maxLength: 20 } : {})} />
  return (
    <div className={taille ? `champ ${taille}` : 'champ'}>
      {scan ? (
        <div className="ligne" style={{ gap: 8 }}>
          <label htmlFor={id} className="etiquette">
            {label}
          </label>
          <span className="marque-scan">
            <Icone nom="scan" taille={11} />
            Scan
          </span>
        </div>
      ) : (
        <label htmlFor={id}>{label}</label>
      )}
      {unite ? (
        <div className="unite">
          {saisie}
          <span>{unite}</span>
        </div>
      ) : (
        saisie
      )}
    </div>
  )
}

// Choix entre deux ou trois options : piste en verre, option choisie en blanc.
// `inactives` : les options qu'on ne peut pas choisir pour l'instant (elles restent affichées, en gris).
export function Segment({
  nom,
  label,
  options,
  valeur,
  surChoix,
  inactives = [],
}: {
  nom: string
  label: string
  options: [string, string][]
  valeur: string
  surChoix?: (valeur: string) => void
  inactives?: string[]
}) {
  return (
    <fieldset className="champ">
      <legend>{label}</legend>
      <div className="segment controle" onChange={surChoix ? (e) => surChoix((e.target as HTMLInputElement).value) : undefined}>
        {options.map(([v, l]) => (
          <label key={v}>
            <input type="radio" name={nom} value={v} defaultChecked={v === valeur} disabled={inactives.includes(v)} />
            {l}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Valeur en lecture seule, à la place d'un champ : libellé au-dessus, valeur sur fond gris.
export function ChampLu({ label, taille, children }: { label: string; taille?: 'plein' | 'moyen' | 'court'; children: ReactNode }) {
  return (
    <div className={taille ? `champ ${taille}` : 'champ'}>
      <span className="etiquette-lue">{label}</span>
      <div className="valeur-lue">{children}</div>
    </div>
  )
}

export function Message({ genre, children }: { genre: 'erreur' | 'ok'; children: ReactNode }) {
  return (
    <p className={`message ${genre}`} role={genre === 'erreur' ? 'alert' : 'status'}>
      <Icone nom={genre === 'erreur' ? 'alerte' : 'coche'} />
      <span>{children}</span>
    </p>
  )
}

// Affiché tant que la base de données n'est pas branchée.
export function BaseAbsente() {
  return (
    <Message genre="erreur">
      La base de données n’est pas encore branchée. Il manque les deux clés Supabase dans les variables
      d’environnement.
    </Message>
  )
}

// Chiffres clés : une carte blanche par chiffre, la valeur en grand puis son libellé et sa précision.
// « suite » : une deuxième note, sur sa ligne (« Vos résultats », 24/12/2026 : les abonnés et les visites du profil de TikTok).
// « href » : la carte est un lien (filtrer une liste, ouvrir ce qu'elle compte) ; « actif » : le filtre qu'elle pose est en cours.
export type Chiffre = { label: string; valeur: string; note?: string; suite?: string; ton?: 'alerte' | 'vert'; icone?: NomIcone; href?: string; actif?: boolean }

export function Tuiles({ chiffres }: { chiffres: Chiffre[] }) {
  return (
    <div className="tuiles">
      {chiffres.map((c) => {
        const classe = `tuile-chiffre${c.ton ? ` ${c.ton}` : ''}${c.href ? ' tuile-lien' : ''}`
        const contenu = (
          <>
            <div className="valeur">{c.valeur}</div>
            <div className="label">
              {c.icone && <Icone nom={c.icone} taille={15} />}
              {c.label}
            </div>
            {c.note && <div className="petit">{c.note}</div>}
            {c.suite && <div className="petit">{c.suite}</div>}
          </>
        )
        return c.href ? (
          <Link key={c.label} href={c.href} className={classe} aria-current={c.actif ? 'true' : undefined} scroll={false}>
            {contenu}
          </Link>
        ) : (
          <div key={c.label} className={classe}>
            {contenu}
          </div>
        )
      })}
    </div>
  )
}
