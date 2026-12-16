import { aujourdhui } from './calculs'
import { jetonMeta } from './donnees-meta'
import { lireRythmes } from './donnees-rythme'
import { emailPret, envoyerEmail } from './email'
import { appelerMeta } from './meta-api'
import { declenchements, droitsDe, joursRecents, phraseRegle, type Regle } from './nigrou'
import { adminClient } from './supabase/admin'

// Après chaque lecture de Meta (toutes les heures, sans personne de connecté) : les règles d'Ahmad sont vérifiées
// sur les chiffres du jour. Une règle ne fait que mettre en pause ou prévenir ; elle ne se déclenche qu'une fois
// par campagne et par jour. Puis, à l'heure du point du matin, le point part par e-mail s'il l'a demandé.
export async function verifierNigrou(moi: string) {
  const admin = adminClient()
  const [{ data: regles }, { data: reglages }] = await Promise.all([
    admin.from('nigrou_regles').select('id,nom,genre,seuil,jours,alors,active,declenchee_le').eq('user_id', moi).eq('active', true),
    admin.from('nigrou_reglages').select('droits,par_email,heure_point,point_envoye_le').eq('user_id', moi).maybeSingle(),
  ])
  const actives = (regles ?? []) as Regle[]
  const droits = droitsDe(reglages?.droits)
  const jour = aujourdhui()
  const email = reglages?.par_email && emailPret() ? ((await admin.auth.admin.getUserById(moi)).data.user?.email ?? null) : null
  const alertes: string[] = []

  if (actives.length) {
    const max = Math.max(...actives.map((r) => r.jours)) + 1
    const [jours, { data: plans }, { data: metas }, { data: deja }] = await Promise.all([
      joursRecents(admin, max, moi),
      admin.from('campagnes').select('id,meta_campagne_id,budget_usd,etat').not('meta_campagne_id', 'is', null),
      admin.from('meta_campagnes').select('id,nom,statut').eq('user_id', moi),
      admin.from('nigrou_journal').select('demande,cible').eq('user_id', moi).eq('origine', 'regle').gte('cree_le', `${jour}T00:00:00Z`),
    ])
    const budgets = new Map(((plans ?? []) as { meta_campagne_id: string; budget_usd: number }[]).map((p) => [p.meta_campagne_id, Number(p.budget_usd)]))
    const campagnes = new Map(((metas ?? []) as { id: string; nom: string; statut: string }[]).map((m) => [m.id, m]))
    const faits = new Set(((deja ?? []) as { demande: string; cible: string }[]).map((d) => `${d.demande}|${d.cible}`))
    const jeton = await jetonMeta(moi)
    for (const r of actives) {
      for (const d of declenchements(r, jours, budgets, jour)) {
        const c = campagnes.get(d.campagne)
        if (!c || c.statut !== 'ACTIVE' || faits.has(`${r.nom}|${c.nom}`)) continue
        faits.add(`${r.nom}|${c.nom}`)
        let resultat: 'fait' | 'prevenu' | 'erreur' | 'refuse_droits' = 'prevenu'
        let detail = d.pourquoi
        if (r.alors === 'pause') {
          if (droits.pause === 'bloque') resultat = 'refuse_droits'
          else if (!jeton) {
            resultat = 'erreur'
            detail = `${d.pourquoi} Meta n’est plus connecté : pas de pause.`
          } else
            try {
              await appelerMeta(c.id, { status: 'PAUSED' }, { jeton, methode: 'POST' })
              const v = await appelerMeta<{ status?: string }>(c.id, { fields: 'status' }, { jeton })
              resultat = v.status === 'PAUSED' ? 'fait' : 'erreur'
              if (resultat === 'fait') {
                await admin.from('meta_campagnes').update({ statut: 'PAUSED' }).eq('user_id', moi).eq('id', c.id)
                await admin.from('campagnes').update({ etat: 'pause' }).eq('meta_campagne_id', c.id).eq('etat', 'encours')
              }
            } catch (e) {
              resultat = 'erreur'
              detail = `${d.pourquoi} Meta a refusé : ${e instanceof Error ? e.message : 'pas de réponse'}.`
            }
        }
        await admin.from('nigrou_journal').insert({ user_id: moi, origine: 'regle', demande: r.nom, cible: c.nom, avant: 'Active', apres: resultat === 'fait' ? 'En pause' : 'Active', resultat, detail: detail.slice(0, 500) })
        const phrase =
          resultat === 'fait'
            ? `Règle déclenchée : j’ai mis « ${c.nom} » en pause. Ta règle « ${r.nom} » : ${d.pourquoi} Relancer te demandera ta confirmation.`
            : resultat === 'prevenu'
              ? `Règle déclenchée, « ${r.nom} » : « ${c.nom} ». ${d.pourquoi}`
              : resultat === 'refuse_droits'
                ? `Ta règle « ${r.nom} » voulait mettre « ${c.nom} » en pause, mais la pause est bloquée dans mes droits. ${d.pourquoi}`
                : `Ta règle « ${r.nom} » voulait mettre « ${c.nom} » en pause : ${detail}`
        await admin.from('nigrou_messages').insert({ user_id: moi, qui: 'nigrou', texte: phrase, page: 'regle' })
        await admin.from('nigrou_regles').update({ declenchee_le: new Date().toISOString() }).eq('id', r.id)
        alertes.push(phrase)
      }
    }
  }
  if (email && alertes.length)
    await envoyerEmail({ a: email, nom: 'Nigrou', sujet: `Nigrou : ${alertes.length} règle${alertes.length > 1 ? 's' : ''} déclenchée${alertes.length > 1 ? 's' : ''}`, texte: alertes.join('\n\n'), html: alertes.map((a) => `<p>${a.replace(/[<>&]/g, '')}</p>`).join('') })

  // Le point du matin par e-mail, une fois par jour, à l'heure choisie (heure d'Algérie).
  const heure = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Africa/Algiers' }))
  if (email && reglages && heure === Number(reglages.heure_point) && reglages.point_envoye_le !== jour) {
    const [{ data: comptes }, { data: brouillons }, { data: journal }, rythmes] = await Promise.all([
      admin.from('meta_comptes').select('nom,id,etat').eq('user_id', moi).eq('lu', true),
      admin.from('campagnes').select('id').not('meta_campagne_id', 'is', null).is('meta_publiee_le', null).neq('etat', 'terminee'),
      admin.from('nigrou_journal').select('demande,cible,resultat').eq('user_id', moi).gte('cree_le', new Date(Date.now() - 86400000).toISOString()),
      // Le rythme des budgets (ligne 6) : s'il ne se lit pas, le point part sans lui.
      lireRythmes(admin, moi, jour).catch(() => ({ lignes: [], seuil: 7 })),
    ])
    const lignes = [
      ...((comptes ?? []) as { nom: string; id: string; etat: number }[]).filter((c) => [2, 3, 7, 9].includes(c.etat)).map((c) => `Compte « ${c.nom || c.id} » : à régler sur Meta.`),
      ...rythmes.lignes.filter((l) => l.r.etat === 'bientot').map((l) => `Budget bientôt fini : ${l.client}, ${l.bc}, fin prévue le ${l.r.fin ? `${l.r.fin.slice(8, 10)}/${l.r.fin.slice(5, 7)}` : ''}. Demande le bon de commande suivant.`),
      ...rythmes.lignes.filter((l) => l.r.etat === 'depasse').map((l) => `Budget dépassé : ${l.client}, ${l.bc} (${l.depense.toFixed(2).replace('.', ',')} $ dépensés sur ${l.budget.toFixed(2).replace('.', ',')} $).`),
      ...((brouillons ?? []).length ? [`${(brouillons ?? []).length} brouillon(s) sur Meta à publier.`] : []),
      ...((journal ?? []) as { demande: string; cible: string; resultat: string }[]).map((j) => `Hier : « ${j.demande} » sur ${j.cible || '—'} (${j.resultat}).`),
    ]
    await envoyerEmail({ a: email, nom: 'Nigrou', sujet: 'Le point du matin de Nigrou', texte: lignes.length ? lignes.join('\n') : 'Rien d’urgent aujourd’hui.', html: (lignes.length ? lignes : ['Rien d’urgent aujourd’hui.']).map((l) => `<p>${l.replace(/[<>&]/g, '')}</p>`).join('') + '<p><a href="https://rubis.ahmatkard.com/nigrou">Ouvrir Nigrou</a></p>' })
    await admin.from('nigrou_reglages').update({ point_envoye_le: jour }).eq('user_id', moi)
  }
}

export { phraseRegle }
