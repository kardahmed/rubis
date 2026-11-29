import { connection } from 'next/server'
import { aujourdhui } from './calculs'

// La date du jour en Algérie, lue au moment de la requête (jamais figée à la construction du site).
export async function jourCourant() {
  await connection()
  return aujourdhui()
}
