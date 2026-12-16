import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/clients/[id]/budgets/[budget]/resultats/page'

// Même écran que la page, ouvert en fenêtre par-dessus le plan média.
export default function Fenetre(props: Parameters<typeof Page>[0]) {
  return (
    <Modale>
      <Page {...props} />
    </Modale>
  )
}
