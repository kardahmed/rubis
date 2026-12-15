// L'adresse d'export d'une liste, en PDF au lieu de l'Excel (même filtres).
export const avecPdf = (adresse: string) =>
  `${adresse}${adresse.includes("?") ? "&" : "?"}format=pdf`;
