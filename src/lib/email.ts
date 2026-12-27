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

// L'e-mail d'invitation d'un client dans son espace.
export function emailInvitation(lien: string, agence: string, client: string) {
  const qui = agence || 'Votre agence'
  const texte = `Bonjour,\n\n${qui} vous a ouvert un espace client${client ? ` pour ${client}` : ''} : vos campagnes, vos devis, vos factures et vos accès, au même endroit.\n\nOuvrez ce lien pour choisir votre mot de passe :\n${lien}\n\nCe lien est valable 7 jours.\n\n${qui}`
  const html = `<!doctype html><html><body style="margin:0;background:#f6f3f2;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1d1b1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;padding:32px">
<tr><td style="font-size:22px;font-weight:700;padding-bottom:12px">Votre espace client</td></tr>
<tr><td style="font-size:15px;line-height:1.55;padding-bottom:24px">${echapper(qui)} vous a ouvert un espace client${client ? ` pour <strong>${echapper(client)}</strong>` : ''} : vos campagnes, vos devis, vos factures et vos accès, au même endroit.</td></tr>
<tr><td style="padding-bottom:24px"><a href="${echapper(lien)}" style="display:inline-block;background:#a8433f;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 26px;border-radius:999px">Choisir mon mot de passe</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#6b6462">Ce lien est valable 7 jours. S'il ne s'ouvre pas, copiez cette adresse dans votre navigateur :<br><span style="word-break:break-all">${echapper(lien)}</span></td></tr>
</table></td></tr></table></body></html>`
  return { sujet: 'Votre espace client', texte, html }
}

// L'e-mail d'invitation d'un project manager dans l'espace de son agence (maquette validée le 27/12/2026).
// « qui » : le propriétaire de l'agence, qui l'invite et signe.
export function emailInvitationMembre(lien: string, agence: string, qui: string, nom: string) {
  const sujet = `Votre accès à l’espace ${agence}`
  const texte = `Bonjour${nom ? ` ${nom}` : ''},\n\n${qui} vous a ouvert un accès à l’espace ${agence} : les clients qui vous sont confiés, leurs campagnes et leurs bons de commande.\n\nOuvrez ce lien pour choisir votre mot de passe :\n${lien}\n\nCe lien est valable 7 jours.\n\n${qui}, ${agence}`
  const html = `<!doctype html><html><body style="margin:0;background:#f6f3f2;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1d1b1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;padding:32px">
<tr><td style="font-size:22px;font-weight:700;padding-bottom:12px">${echapper(sujet)}</td></tr>
<tr><td style="font-size:15px;line-height:1.55;padding-bottom:24px">Bonjour${nom ? ` ${echapper(nom)}` : ''}, ${echapper(qui)} vous a ouvert un accès à l’espace <strong>${echapper(agence)}</strong> : les clients qui vous sont confiés, leurs campagnes et leurs bons de commande.</td></tr>
<tr><td style="padding-bottom:24px"><a href="${echapper(lien)}" style="display:inline-block;background:#a8433f;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 26px;border-radius:999px">Choisir mon mot de passe</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#6b6462">Ce lien est valable 7 jours. S'il ne s'ouvre pas, copiez cette adresse dans votre navigateur :<br><span style="word-break:break-all">${echapper(lien)}</span><br><br>${echapper(qui)}, ${echapper(agence)}</td></tr>
</table></td></tr></table></body></html>`
  return { sujet, texte, html }
}

// L'e-mail du rapport d'un client (onglet « Rapport », 17/12/2026) : les mêmes mots que le message WhatsApp, et le lien.
export function emailRapport(lien: string, agence: string, periode: string) {
  const sujet = `Rapport de vos campagnes, ${periode}`
  const texte = `Bonjour, voici le rapport de vos campagnes, ${periode} :\n${lien}${agence ? `\n\n${agence}` : ''}`
  const html = `<!doctype html><html><body style="margin:0;background:#f6f3f2;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1d1b1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;padding:32px">
<tr><td style="font-size:22px;font-weight:700;padding-bottom:12px">Rapport de vos campagnes</td></tr>
<tr><td style="font-size:15px;line-height:1.55;padding-bottom:24px">Bonjour, voici le rapport de vos campagnes, ${echapper(periode)}.</td></tr>
<tr><td style="padding-bottom:24px"><a href="${echapper(lien)}" style="display:inline-block;background:#a8433f;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 26px;border-radius:999px">Ouvrir le rapport</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#6b6462">S'il ne s'ouvre pas, copiez cette adresse dans votre navigateur :<br><span style="word-break:break-all">${echapper(lien)}</span>${agence ? `<br><br>${echapper(agence)}` : ''}</td></tr>
</table></td></tr></table></body></html>`
  return { sujet, texte, html }
}
