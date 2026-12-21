// Ce que la carte de la page Ads doit savoir des lieux (maquette validée le 21/12/2026) : les 48 wilayas dont elle a les
// contours (Natural Earth, public/carte/wilayas.json), le chef-lieu de chaque wilaya et quelques grandes villes (pour un
// ciblage « ville + rayon » de Meta et pour poser les points), et le numéro de chaque pays sur la carte du monde.

// Les noms des 48 wilayas tels que public/carte/wilayas.json les écrit.
export const WILAYAS_CARTE = [
  'Adrar', 'Alger', 'Annaba', 'Aïn Defla', 'Aïn Témouchent', 'Batna', 'Biskra', 'Blida', 'Bordj Bou Arréridj', 'Bouira',
  'Boumerdès', 'Béchar', 'Béjaïa', 'Chlef', 'Constantine', 'Djelfa', 'El Bayadh', 'El Oued', 'El Tarf', 'Ghardaïa', 'Guelma',
  'Illizi', 'Jijel', 'Khenchela', 'Laghouat', "M'Sila", 'Mascara', 'Mila', 'Mostaganem', 'Médéa', 'Naâma', 'Oran', 'Ouargla',
  'Oum el Bouaghi', 'Relizane', 'Saïda', 'Sidi Bel Abbès', 'Skikda', 'Souk Ahras', 'Sétif', 'Tamanghasset', 'Tiaret', 'Tindouf',
  'Tipaza', 'Tissemsilt', 'Tizi Ouzou', 'Tlemcen', 'Tébessa',
] as const

// « Aïn Témouchent », « Ain Temouchent Province », « wilaya d’Aïn Témouchent » : la même clé.
export const cleLieu = (nom: string) =>
  nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^wilaya\s+(de\s+|d['’]\s*)?/, '')
    .replace(/\s+(province|wilaya|city)$/, '')
    .replace(/['’`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const ALIAS: Record<string, string> = { algiers: 'alger', tamanrasset: 'tamanghasset', 'el djazair': 'alger' }
const PAR_CLE = new Map(WILAYAS_CARTE.map((w) => [cleLieu(w), w as string]))

// La wilaya de la carte qui porte ce nom (celui de Meta, de Rubis ou du client), ou rien.
export function wilayaDeLaCarte(nom: string): string | null {
  const cle = cleLieu(nom)
  return PAR_CLE.get(ALIAS[cle] ?? cle) ?? null
}

// Le nom à écrire : celui que Rubis emploie partout.
const NOM_RUBIS: Record<string, string> = { Tamanghasset: 'Tamanrasset', 'Oum el Bouaghi': 'Oum El Bouaghi', "M'Sila": 'M’Sila' }
export const nomWilaya = (carte: string) => NOM_RUBIS[carte] ?? carte

// Les chefs-lieux des 58 wilayas, puis quelques grandes villes : [longitude, latitude].
const VILLES: [string, number, number][] = [
  ['Adrar', -0.294, 27.874], ['Chlef', 1.335, 36.165], ['Laghouat', 2.865, 33.8], ['Oum El Bouaghi', 7.113, 35.877],
  ['Batna', 6.174, 35.556], ['Béjaïa', 5.056, 36.751], ['Biskra', 5.728, 34.851], ['Béchar', -2.217, 31.617],
  ['Blida', 2.828, 36.47], ['Bouira', 3.902, 36.375], ['Tamanrasset', 5.523, 22.785], ['Tébessa', 8.124, 35.404],
  ['Tlemcen', -1.315, 34.878], ['Tiaret', 1.317, 35.371], ['Tizi Ouzou', 4.046, 36.712], ['Alger', 3.059, 36.754],
  ['Djelfa', 3.263, 34.673], ['Jijel', 5.766, 36.82], ['Sétif', 5.414, 36.19], ['Saïda', 0.152, 34.831],
  ['Skikda', 6.909, 36.876], ['Sidi Bel Abbès', -0.631, 35.19], ['Annaba', 7.766, 36.9], ['Guelma', 7.426, 36.462],
  ['Constantine', 6.615, 36.365], ['Médéa', 2.754, 36.264], ['Mostaganem', 0.089, 35.931], ['M’Sila', 4.542, 35.706],
  ['Mascara', 0.14, 35.397], ['Ouargla', 5.325, 31.949], ['Oran', -0.633, 35.697], ['El Bayadh', 1.02, 33.683],
  ['Illizi', 8.467, 26.483], ['Bordj Bou Arréridj', 4.763, 36.073], ['Boumerdès', 3.477, 36.766], ['El Tarf', 8.314, 36.767],
  ['Tindouf', -8.147, 27.671], ['Tissemsilt', 1.811, 35.607], ['El Oued', 6.867, 33.368], ['Khenchela', 7.143, 35.436],
  ['Souk Ahras', 7.951, 36.286], ['Tipaza', 2.448, 36.589], ['Mila', 6.264, 36.45], ['Aïn Defla', 1.968, 36.264],
  ['Naâma', -0.313, 33.267], ['Aïn Témouchent', -1.14, 35.297], ['Ghardaïa', 3.674, 32.49], ['Relizane', 0.556, 35.737],
  ['Timimoun', 0.231, 29.264], ['Bordj Badji Mokhtar', 0.955, 21.328], ['Ouled Djellal', 5.069, 34.418],
  ['Béni Abbès', -2.17, 30.131], ['In Salah', 2.461, 27.193], ['In Guezzam', 5.77, 19.567], ['Touggourt', 6.067, 33.106],
  ['Djanet', 9.484, 24.553], ['El M’Ghair', 5.917, 33.95], ['El Meniaa', 2.883, 30.583],
  ['Ténès', 1.304, 36.512], ['Khemis Miliana', 2.22, 36.261], ['Miliana', 2.228, 36.305], ['Boufarik', 2.913, 36.575],
  ['Bou Saâda', 4.174, 35.213], ['El Eulma', 5.69, 36.153], ['Barika', 5.366, 35.389], ['Hassi Messaoud', 6.054, 31.702],
  ['Bab Ezzouar', 3.183, 36.726], ['Rouiba', 3.281, 36.738], ['Chéraga', 2.959, 36.767], ['Aïn Benian', 2.922, 36.803],
  ['Bordj El Kiffan', 3.193, 36.748], ['Dar El Beïda', 3.213, 36.714], ['Oued Rhiou', 0.92, 35.96], ['Boukadir', 1.126, 36.066],
  ['Oued Fodda', 1.536, 36.186], ['Aïn Oussera', 2.906, 35.451], ['Arzew', -0.317, 35.854], ['Es Senia', -0.627, 35.648],
  ['Bir El Djir', -0.55, 35.72], ['Akbou', 4.534, 36.457], ['Azazga', 4.37, 36.745], ['Lakhdaria', 3.596, 36.564],
  ['Cherchell', 2.19, 36.608], ['Koléa', 2.766, 36.638], ['Hadjout', 2.413, 36.513], ['Sougueur', 1.497, 35.186],
  ['Frenda', 1.043, 35.065], ['Aflou', 2.103, 34.112], ['Messaad', 3.505, 34.154], ['Tamanghasset', 5.523, 22.785],
]
const VILLE_PAR_CLE = new Map(VILLES.map(([nom, lon, lat]) => [cleLieu(nom), [lon, lat] as [number, number]]))

// Une ville ciblée par Meta (« Chlef », « Algiers ») : ses coordonnées, ou rien si la carte ne la connaît pas.
export function coordonneesVille(nom: string): [number, number] | null {
  const cle = cleLieu(nom)
  return VILLE_PAR_CLE.get(ALIAS[cle] ?? cle) ?? null
}

// Le chef-lieu d'une wilaya de la carte : là où les points de la wilaya se resserrent.
export const chefLieu = (wilaya: string) => coordonneesVille(nomWilaya(wilaya)) ?? coordonneesVille(wilaya)

// Le numéro d'un pays sur la carte du monde (public/carte/monde.json, ISO 3166 numérique), d'après son code à deux lettres.
export const PAYS_CARTE: Record<string, string> = {
  DZ: '012', MA: '504', TN: '788', LY: '434', EG: '818', MR: '478', ML: '466', NE: '562', SN: '686', CI: '384', CM: '120',
  FR: '250', BE: '056', LU: '442', CH: '756', ES: '724', PT: '620', IT: '380', DE: '276', NL: '528', AT: '040', GB: '826',
  IE: '372', SE: '752', NO: '578', DK: '208', FI: '246', PL: '616', CZ: '203', GR: '300', RO: '642', TR: '792', US: '840',
  CA: '124', MX: '484', BR: '076', AE: '784', SA: '682', QA: '634', KW: '414', BH: '048', OM: '512', JO: '400', LB: '422',
  IQ: '368', SY: '760', PS: '275', CN: '156', JP: '392', IN: '356', RU: '643', UA: '804', AU: '036',
}

// Les pays que Rubis écrit en français (zones des campagnes, ciblage de Meta) et leur code à deux lettres.
export const NOMS_PAYS: Record<string, string> = {
  DZ: 'Algérie', FR: 'France', TN: 'Tunisie', MA: 'Maroc', LY: 'Libye', MR: 'Mauritanie', EG: 'Égypte', BE: 'Belgique',
  CH: 'Suisse', ES: 'Espagne', IT: 'Italie', DE: 'Allemagne', GB: 'Royaume-Uni', CA: 'Canada', US: 'États-Unis', TR: 'Turquie',
  AE: 'Émirats arabes unis', SA: 'Arabie saoudite', QA: 'Qatar', SN: 'Sénégal', CI: 'Côte d’Ivoire', ML: 'Mali', NE: 'Niger',
  NL: 'Pays-Bas', PT: 'Portugal', LU: 'Luxembourg', AT: 'Autriche', IE: 'Irlande', SE: 'Suède', NO: 'Norvège', DK: 'Danemark',
  KW: 'Koweït', OM: 'Oman', BH: 'Bahreïn', JO: 'Jordanie', LB: 'Liban', CM: 'Cameroun',
}
const CODE_PAR_CLE = new Map(Object.entries(NOMS_PAYS).map(([code, nom]) => [cleLieu(nom), code]))
export const codePays = (nom: string) => CODE_PAR_CLE.get(cleLieu(nom)) ?? (/^[A-Z]{2}$/.test(nom.trim()) ? nom.trim() : null)
