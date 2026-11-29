import type { ModePaiement } from './types'

// Libellés des modes de paiement et du justificatif attendu pour chacun.
export const MODES: Record<ModePaiement, string> = { virement: 'Virement', cheque: 'Chèque', especes: 'Espèces' }
export const PREUVES: Record<ModePaiement, string> = {
  virement: 'Avis de virement',
  cheque: 'Image du chèque',
  especes: 'Reçu signé',
}
