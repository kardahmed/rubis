import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/espace/bon-de-commande/page'

// Même écran que la page, ouvert en fenêtre par-dessus l'espace du client.
export default function Fenetre() {
  return (
    <Modale>
      <Page />
    </Modale>
  )
}
