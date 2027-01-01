// Envoi d'e-mails par Resend. La clé est lue dans les variables d'environnement du serveur (RESEND_API_KEY),
// jamais envoyée au navigateur. L'adresse d'envoi doit appartenir à un domaine vérifié chez Resend.
const CLE = process.env.RESEND_API_KEY ?? ''
export const EXPEDITEUR = process.env.RESEND_FROM || 'Rubis <rubis@ahmatkard.com>'

export const emailPret = () => Boolean(CLE)

const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

// Envoie un e-mail. Rend null si c'est parti, sinon la raison donnée par Resend.
export async function envoyerEmail(m: { a: string; sujet: string; texte: string; html: string; repondreA?: string; nom?: string }): Promise<string | null> {
  if (!CLE) return 'clé Resend absente'
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${CLE}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: m.nom ? `${m.nom.replace(/[<>"]/g, '')} <${EXPEDITEUR.match(/<(.+)>/)?.[1] ?? EXPEDITEUR}>` : EXPEDITEUR,
        to: [m.a],
        subject: m.sujet,
        text: m.texte,
        html: m.html,
        ...(m.repondreA ? { reply_to: m.repondreA } : {}),
      }),
    })
    if (r.ok) return null
    const corps = (await r.json().catch(() => ({}))) as { message?: string }
    return corps.message ?? `erreur ${r.status}`
  } catch {
    return 'Resend injoignable'
  }
}

// Le cadre commun des e-mails de Rubis (maquette v2 validée par Ahmad le 28/12/2026) : le logo Rubis, le visuel du rubis en
// verre (fait sur Higgsfield), une carte blanche avec le titre, le texte et le bouton rouge, puis l'adresse du lien à copier.
// Les images sont servies par Rubis lui-même (public/email), depuis le site du lien. Sur téléphone, le bouton prend toute
// la largeur et les tuiles passent par deux. Sans images, l'e-mail se lit quand même : elles sont toutes décoratives.
const POLICE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Helvetica,Arial,sans-serif"
const GRAS = 'color:#1b1b1f;font-weight:650'

const siteDe = (lien: string) => {
  try {
    return new URL(lien).origin
  } catch {
    return ''
  }
}

type Tuile = { image: string; texte: string }

function cadre(m: { lien: string; titre: string; apercu: string; corps: string; tuiles?: Tuile[]; bouton: string; note?: string; signature?: string }) {
  const site = echapper(siteDe(m.lien))
  const lien = echapper(m.lien)
  const tuiles = m.tuiles?.length
    ? `<div style="font-size:0;line-height:0"><!--[if mso]><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><![endif]-->${m.tuiles
        .map(
          (t) =>
            `<!--[if mso]><td width="130" valign="top"><![endif]--><div class="tuile" style="display:inline-block;width:25%;min-width:120px;vertical-align:top;padding:0 0 16px"><img src="${site}/email/${t.image}" width="44" height="44" alt="" style="display:block;border:0;margin:0 0 10px"><div style="font-family:${POLICE};font-size:14px;line-height:18px;font-weight:600;color:#1b1b1f">${echapper(t.texte)}</div></div><!--[if mso]></td><![endif]-->`,
        )
        .join('')}<!--[if mso]></tr></table><![endif]--></div>`
    : ''
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${echapper(m.titre)}</title>
<style>
@media (max-width:520px){.contenu{padding:28px 22px 4px !important}.titre{font-size:26px !important;line-height:32px !important}.tuile{width:50% !important}.bouton{width:100% !important}.bouton a{display:block !important;text-align:center !important}}
</style>
</head>
<body style="margin:0;padding:0;background:#f1f1f4;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${echapper(m.apercu)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f1f4">
<tr><td align="center" style="padding:28px 12px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="padding:0 4px 16px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:0 10px 0 0"><img src="${site}/email/logo.png" width="30" height="30" alt="" style="display:block;border:0"></td>
<td style="font-family:${POLICE};font-size:17px;line-height:30px;font-weight:650;letter-spacing:-0.2px;color:#1b1b1f">Rubis</td>
</tr></table>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e4e4e9;border-radius:24px">
<img src="${site}/email/entete.jpg" width="598" alt="" style="display:block;width:100%;max-width:598px;height:auto;border:0;border-radius:23px 23px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td class="contenu" style="padding:36px 40px 6px">
<h1 class="titre" style="margin:0 0 14px;font-family:${POLICE};font-size:30px;line-height:36px;font-weight:700;letter-spacing:-0.6px;color:#1b1b1f">${echapper(m.titre)}</h1>
<p style="margin:${tuiles ? '0 0 24px' : '0'};font-family:${POLICE};font-size:16px;line-height:26px;color:#3e3e45">${m.corps}</p>
${tuiles}
<table role="presentation" class="bouton" cellpadding="0" cellspacing="0" border="0" style="margin:${tuiles ? '22px' : '28px'} 0 ${m.note ? '14px' : '34px'}"><tr>
<td style="border-radius:999px;background:#d34048"><a href="${lien}" style="display:inline-block;padding:16px 30px;font-family:${POLICE};font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${echapper(m.bouton)}</a></td>
</tr></table>
${m.note ? `<p style="margin:0 0 34px;font-family:${POLICE};font-size:13px;line-height:20px;color:#66666e">${echapper(m.note)}</p>` : ''}
</td></tr>
</table>
</td></tr>
<tr><td style="padding:22px 4px 0;font-family:${POLICE};font-size:12.5px;line-height:19px;color:#66666e">S'il ne s'ouvre pas, copiez cette adresse dans votre navigateur :<br><a href="${lien}" style="color:#c2343b;text-decoration:none;word-break:break-all">${lien}</a>${m.signature ? `<br><br>${echapper(m.signature)}` : ''}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

// L'e-mail d'invitation d'un client dans son espace (maquette v2 validée le 28/12/2026) : les mêmes mots qu'avant, dans le
// cadre de Rubis ; ce que l'espace réunit, en quatre tuiles avec les icônes de son menu.
export function emailInvitation(lien: string, agence: string, client: string) {
  const qui = agence || 'Votre agence'
  const texte = `Bonjour,\n\n${qui} vous a ouvert un espace client${client ? ` pour ${client}` : ''} : vos campagnes, vos devis, vos factures et vos accès, au même endroit.\n\nOuvrez ce lien pour choisir votre mot de passe :\n${lien}\n\nCe lien est valable 7 jours.\n\n${qui}`
  const html = cadre({
    lien,
    titre: 'Votre espace client',
    apercu: `${qui} vous a ouvert un espace client${client ? ` pour ${client}` : ''}.`,
    corps: `${echapper(qui)} vous a ouvert un espace client${client ? ` pour <strong style="${GRAS}">${echapper(client)}</strong>` : ''}. Au même endroit :`,
    tuiles: [
      { image: 'tuile-campagnes.png', texte: 'Vos campagnes' },
      { image: 'tuile-devis.png', texte: 'Vos devis' },
      { image: 'tuile-factures.png', texte: 'Vos factures' },
      { image: 'tuile-acces.png', texte: 'Vos accès' },
    ],
    bouton: 'Choisir mon mot de passe',
    note: 'Ce lien est valable 7 jours.',
  })
  return { sujet: 'Votre espace client', texte, html }
}

// L'e-mail d'invitation d'un project manager dans l'espace de son agence (maquette validée le 27/12/2026, dans le cadre de
// Rubis depuis le 28/12/2026). « qui » : le propriétaire de l'agence, qui l'invite et signe.
export function emailInvitationMembre(lien: string, agence: string, qui: string, nom: string) {
  const sujet = `Votre accès à l’espace ${agence}`
  const texte = `Bonjour${nom ? ` ${nom}` : ''},\n\n${qui} vous a ouvert un accès à l’espace ${agence} : les clients qui vous sont confiés, leurs campagnes et leurs bons de commande.\n\nOuvrez ce lien pour choisir votre mot de passe :\n${lien}\n\nCe lien est valable 7 jours.\n\n${qui}, ${agence}`
  const html = cadre({
    lien,
    titre: sujet,
    apercu: `Bonjour${nom ? ` ${nom}` : ''}, ${qui} vous a ouvert un accès à l’espace ${agence}.`,
    corps: `Bonjour${nom ? ` ${echapper(nom)}` : ''}, ${echapper(qui)} vous a ouvert un accès à l’espace <strong style="${GRAS}">${echapper(agence)}</strong> : les clients qui vous sont confiés, leurs campagnes et leurs bons de commande.`,
    bouton: 'Choisir mon mot de passe',
    note: 'Ce lien est valable 7 jours.',
    signature: `${qui}, ${agence}`,
  })
  return { sujet, texte, html }
}

// L'e-mail du rapport d'un client (onglet « Rapport », 17/12/2026, dans le cadre de Rubis depuis le 28/12/2026) : les mêmes
// mots que le message WhatsApp, et le lien.
export function emailRapport(lien: string, agence: string, periode: string) {
  const sujet = `Rapport de vos campagnes, ${periode}`
  const texte = `Bonjour, voici le rapport de vos campagnes, ${periode} :\n${lien}${agence ? `\n\n${agence}` : ''}`
  const html = cadre({
    lien,
    titre: 'Rapport de vos campagnes',
    apercu: `Bonjour, voici le rapport de vos campagnes, ${periode}.`,
    corps: `Bonjour, voici le rapport de vos campagnes, ${echapper(periode)}.`,
    bouton: 'Ouvrir le rapport',
    signature: agence || undefined,
  })
  return { sujet, texte, html }
}

// Le lien d'accès envoyé au client (maquette validée le 01/01/2027) : mon message, tel que je l'ai écrit, et le lien.
export function emailAcces(lien: string, agence: string, message: string) {
  const sujet = 'L’accès à vos comptes, pour lancer vos campagnes'
  const texte = `${message}\n\n${lien}${agence ? `\n\n${agence}` : ''}`
  const html = cadre({
    lien,
    titre: 'Donnez l’accès à votre agence',
    apercu: message.slice(0, 140),
    corps: echapper(message).replace(/\n/g, '<br>'),
    bouton: 'Commencer',
    note: 'Vous restez propriétaire de vos comptes. Aucun mot de passe ne vous est demandé.',
    signature: agence || undefined,
  })
  return { sujet, texte, html }
}

// À moi : un client est bloqué dans le partage de ses accès, ou demande un appel.
export function emailBlocage(lien: string, client: string, quoi: string, detail: string) {
  const sujet = `${client} : ${quoi}`
  const texte = `${client} : ${quoi}.${detail ? `\n${detail}` : ''}\n\n${lien}`
  const html = cadre({ lien, titre: quoi, apercu: sujet, corps: `<strong style="${GRAS}">${echapper(client)}</strong>${detail ? `<br>${echapper(detail)}` : ''}`, bouton: 'Ouvrir ses accès' })
  return { sujet, texte, html }
}
