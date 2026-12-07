// Appelé une fois, au démarrage du serveur. Rien ne se fait pendant la construction du site, ni hors du serveur Node.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    if (process.env.NEXT_PHASE === 'phase-production-build') return
    const { reprendreLecturesMeta } = await import('./lib/meta-reprise')
    reprendreLecturesMeta()
  }
}
