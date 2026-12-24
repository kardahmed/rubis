import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/media-buying/attribuer-tiktok/page'

// Même écran que la page, ouvert en fenêtre par-dessus Media buying (onglet TikTok).
export default function Fenetre(props: Parameters<typeof Page>[0]) {
  return (
    <Modale>
      <Page {...props} />
    </Modale>
  )
}
