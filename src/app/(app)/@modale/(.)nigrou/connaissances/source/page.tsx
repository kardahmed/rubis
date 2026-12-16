import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/nigrou/connaissances/source/page'

// Même écran que la page, ouvert en fenêtre par-dessus les connaissances de Nigrou.
export default function Fenetre() {
  return (
    <Modale>
      <Page />
    </Modale>
  )
}
