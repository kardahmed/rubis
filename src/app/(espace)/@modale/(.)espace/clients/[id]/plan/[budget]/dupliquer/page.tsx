import { Modale } from '@/components/Modale'
import Page from '@/app/(dialogue)/espace/clients/[id]/plan/[budget]/dupliquer/page'

// Même écran que la page, ouvert en fenêtre par-dessus l'espace de l'agence.
export default function Fenetre(props: Parameters<typeof Page>[0]) {
  return (
    <Modale>
      <Page {...props} />
    </Modale>
  )
}
