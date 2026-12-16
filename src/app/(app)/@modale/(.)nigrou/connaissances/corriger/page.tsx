import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/nigrou/connaissances/corriger/page'

// Même écran que la page, ouvert en fenêtre par-dessus les connaissances de Nigrou.
export default function Fenetre(props: Parameters<typeof Page>[0]) {
  return (
    <Modale>
      <Page {...props} />
    </Modale>
  )
}
