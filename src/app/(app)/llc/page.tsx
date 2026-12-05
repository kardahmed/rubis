import { redirect } from 'next/navigation'

// « LLC » en haut du menu : la première rubrique de la LLC.
export default function Llc() {
  redirect('/llc/factures')
}
