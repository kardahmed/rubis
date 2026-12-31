import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/llc/clients/[id]/budgets/[budget]/campagnes/page'

// Même écran que la page, ouvert en fenêtre par-dessus la page en cours.
export default function Fenetre(props: Parameters<typeof Page>[0]) {
  return (
    <Modale>
      <Page {...props} />
    </Modale>
  )
}
