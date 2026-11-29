import type { ModePaiement } from './types'

// Libellés des modes de paiement et du justificatif attendu pour chacun.
export const MODES: Record<ModePaiement, string> = { virement: 'Virement', cheque: 'Chèque', especes: 'Espèces' }
export const PREUVES: Record<ModePaiement, string> = {
  virement: 'Avis de virement',
  cheque: 'Image du chèque',
  especes: 'Reçu signé',
}

// Libellé du bouton qui photographie ou joint ce justificatif.
export const SCANNER: Record<ModePaiement, string> = {
  virement: 'Joindre l’avis de virement',
  cheque: 'Scanner le chèque',
  especes: 'Scanner le reçu signé',
}
