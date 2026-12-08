// La tête de Nigrou : le chat taillé, les yeux en rubis taillés (choisie par Ahmad le 06/12/2026). Seulement de son côté.
export function TeteNigrou({ taille = 40 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 72 72" role="img" aria-label="Nigrou" style={{ flex: 'none', display: 'block' }}>
      <path d="M13 7L27 19L36 17L45 19L59 7L63 30L66 44L55 58L36 65L17 58L6 44L9 30Z" fill="#1B1B1F" />
      <path d="M13 7L9 30L22 31Z" fill="#2E2E36" />
      <path d="M13 7L22 31L27 19Z" fill="#3A3A44" />
      <path d="M59 7L45 19L50 31Z" fill="#2E2E36" />
      <path d="M59 7L50 31L63 30Z" fill="#131316" />
      <path d="M27 19L36 17L36 36L22 31Z" fill="#24242A" />
      <path d="M36 17L45 19L50 31L36 36Z" fill="#1B1B1F" />
      <path d="M9 30L22 31L20 46L6 44Z" fill="#24242A" />
      <path d="M50 31L63 30L66 44L52 46Z" fill="#1B1B1F" />
      <path d="M22 31L36 36L36 49L20 46Z" fill="#1B1B1F" />
      <path d="M36 36L50 31L52 46L36 49Z" fill="#131316" />
      <path d="M6 44L20 46L17 58Z" fill="#2E2E36" />
      <path d="M20 46L36 49L36 65L17 58Z" fill="#24242A" />
      <path d="M52 46L66 44L55 58Z" fill="#131316" />
      <path d="M36 49L52 46L55 58L36 65Z" fill="#1B1B1F" />
      <path d="M18.5 39.5L25 35.2L31 39.5Z" fill="#F29A9C" />
      <path d="M18.5 39.5L31 39.5L25 43.4Z" fill="#D34048" />
      <path d="M25 36.4L26.2 39.5L25 42.4L23.8 39.5Z" fill="#1B1B1F" />
      <path d="M53.5 39.5L47 35.2L41 39.5Z" fill="#F29A9C" />
      <path d="M53.5 39.5L41 39.5L47 43.4Z" fill="#D34048" />
      <path d="M47 36.4L48.2 39.5L47 42.4L45.8 39.5Z" fill="#1B1B1F" />
      <path d="M33.6 49.2H38.4L36 52.4Z" fill="#E45C5F" />
    </svg>
  )
}
