// La photo d'une page : celle de Meta, ou son initiale si Meta n'en donne pas.
export function PhotoPage({ photo, nom, taille = 36 }: { photo: string; nom: string; taille?: number }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" width={taille} height={taille} referrerPolicy="no-referrer" style={{ width: taille, height: taille, borderRadius: 999, objectFit: 'cover', flex: 'none', background: 'var(--remplissage)' }} />
  ) : (
    <span aria-hidden="true" style={{ width: taille, height: taille, borderRadius: 999, flex: 'none', background: 'var(--remplissage)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
      {(nom || '?').slice(0, 1).toUpperCase()}
    </span>
  )
}
