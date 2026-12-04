import { redirect } from 'next/navigation'

// L'entrée de l'espace : la première rubrique.
export default function Espace() {
  redirect('/espace/informations')
}
