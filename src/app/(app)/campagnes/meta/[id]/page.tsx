import { notFound, redirect } from 'next/navigation'

// Une campagne de Meta s'ouvre dans Media buying, sur ses ad sets, comme dans le Gestionnaire de publicités de Meta
// (demandé le 27/12/2026) : le menu, la période, la recherche, les filtres et les colonnes restent ceux de Media buying,
// et ce qui diffuse passe en premier. Les anciens liens vers cette page y mènent.
export default async function CampagneSurMeta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d{1,32}$/.test(id)) notFound()
  redirect(`/media-buying?${new URLSearchParams({ niveau: 'adsets', sel: id }).toString()}`)
}
