import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/espace/projets/fait/page'

// Même écran que la page, ouvert en fenêtre par-dessus l'espace du client.
export default function Fenetre(props: Parameters<typeof Page>[0]) {
  return (
    <Modale>
      <Page {...props} />
    </Modale>
  )
}
