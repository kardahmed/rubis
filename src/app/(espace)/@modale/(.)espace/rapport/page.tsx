import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/espace/rapport/page'

// Même écran que la page, ouvert en fenêtre par-dessus la page Ads du client.
export default function Fenetre(props: Parameters<typeof Page>[0]) {
  return (
    <Modale>
      <Page {...props} />
    </Modale>
  )
}
