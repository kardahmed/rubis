import { redirect } from 'next/navigation'

// L'accueil sera le tableau de bord (lot 5). En attendant, on arrive sur les clients.
export default function Accueil() {
  redirect('/clients')
}
