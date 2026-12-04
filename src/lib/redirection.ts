// Redirection d'une route vers une page de l'application.
// L'adresse est relative : derrière l'hébergeur, l'adresse que voit le serveur n'est pas celle du site (0.0.0.0:3000).
// C'est donc le navigateur qui la complète, avec l'adresse qu'il a lui-même appelée.
export const allerVers = (chemin: string) => new Response(null, { status: 307, headers: { Location: chemin } })
