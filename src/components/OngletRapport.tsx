import { preparerAnalyseRapport, validerAnalyseRapport } from '@/app/(app)/clients/rapport-analyse-actions'
import { ActionsRapport } from '@/components/ActionsRapport'
import { BoutonAnalyse, RelireBientot } from '@/components/Analyse'
import { VueAnalyseRapport } from '@/components/AnalyseRapport'
import { CampagnesClient, lireFiltres } from '@/components/CampagnesClient'
import { ChoixDates } from '@/components/ChoixDates'
import { OngletsRapport, type Vue } from '@/components/EditeurAnalyse'
import { Pastille } from '@/components/pastilles'
import { Icone, Message, Tuiles, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { lireProfil } from '@/lib/donnees'
import { lireAnalyseRapport, lireAnalyseValidee, periodeAnalyse, type AnalyseRapport } from '@/lib/donnees-rapport-analyse'
import type { MesAds } from '@/lib/espace-client'
import { iaActive } from '@/lib/ia'
import { periodeDe } from '@/lib/periodes'
import { chiffresRapport, direPeriode, lireRapport, numeroWhatsApp } from '@/lib/rapport'
import { aVerifier, reverifierRapport } from '@/lib/rapport-analyse'
import type { Client } from '@/lib/types'

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : Array.isArray(v) ? (v[0] ?? '') : '')

// Ce que disent les retours des actions de l'analyse.
const RETOURS: Record<string, string> = {
  cle: 'Il manque la clé de l’IA (ANTHROPIC_API_KEY) dans les variables de l’hébergement : Nigrou ne peut pas écrire.',
  table: 'La table des analyses n’est pas encore dans la base : la migration du 27/12/2026 n’est pas appliquée.',
  vide: 'Rien à valider : toutes les cases sont vides.',
  introuvable: 'Ce brouillon n’existe plus, ou Nigrou ne l’a pas fini. Recharge la page.',
}

// Un brouillon commencé il y a plus de huit minutes ne finira plus (le serveur a redémarré pendant que Nigrou écrivait).
const interrompue = (a: AnalyseRapport) => a.etat === 'attente' && Date.now() - Date.parse(a.cree_le) > 8 * 60_000

// L'onglet « Rapport » de la fiche (maquette validée le 17/12/2026) : la période, puis le rapport tel qu'il le recevra.
// L'analyse et les recommandations (maquette validée le 27/12/2026) : Nigrou écrit le brouillon de la période, je le corrige
// dans « Analyse » et « Recommandations », puis « Valider pour le client » : le PDF et le lien de son rapport le montrent.
export async function OngletRapport({ client, sp }: { client: Client; sp: Record<string, string | string[] | undefined> }) {
  const jour = aujourdhui()
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au), jour)
  const [ads, profil, analyse] = await Promise.all([lireRapport(client.id, periode, jour), lireProfil(), lireAnalyseRapport(client.id, periode)])
  // La version validée que garde le rapport : celle de l'analyse affichée, ou une plus ancienne si le brouillon affiché est neuf.
  const validee = analyse && analyse !== 'absente' ? (analyse.texte ? analyse : await lireAnalyseValidee(client.id, periode)) : null
  const choix = (
    <ChoixDates chemin={`/clients/${client.id}`} autres="onglet=rapport" cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={jour} />
  )
  const actionsRapport = (
    <ActionsRapport
      client={client.id}
      cle={periode.cle}
      du={periode.depuis ?? ''}
      au={periode.jusqua}
      pdf={`/clients/${client.id}/rapport/pdf${periode.cle === 'dates' ? `?du=${periode.depuis}&au=${periode.jusqua}` : periode.cle ? `?periode=${periode.cle}` : ''}`}
      email={client.email.trim()}
      whatsapp={numeroWhatsApp(client.telephone)}
      periode={direPeriode(periode, jour)}
    />
  )
  const cadre = (
    <div className="cadre-rapport">
      <div className="ligne entre" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div className="deux-lignes" style={{ gap: 4 }}>
          <h2>Rapport de vos campagnes</h2>
          <span className="sous">
            {client.nom}, {direPeriode(periode, jour)}
          </span>
        </div>
        {profil?.nom && <span className="fort">{profil.nom}</span>}
      </div>
      <CorpsRapport ads={ads} jour={jour} bc={client.budget_ads === 'bc'} />
      {validee?.texte && <VueAnalyseRapport texte={validee.texte} periode={validee.au !== periode.jusqua ? periodeAnalyse(validee) : undefined} />}
    </div>
  )
  const entete = (
    <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 12 }}>
      {choix}
      {actionsRapport}
    </div>
  )
  // Avant la migration : l'onglet d'avant, sans analyse.
  if (analyse === 'absente')
    return (
      <>
        {entete}
        {cadre}
      </>
    )

  const retour = un(sp.analyse)
  const caches = { client: client.id, ...(periode.cle ? { periode: periode.cle } : {}), ...(periode.cle === 'dates' ? { du: periode.depuis ?? '', au: periode.jusqua } : {}) }
  const champsPeriode = Object.entries(caches).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)
  const lien = (vue: Vue) => {
    const p = new URLSearchParams({ onglet: 'rapport' })
    if (periode.cle) p.set('periode', periode.cle)
    if (periode.cle === 'dates') {
      p.set('du', periode.depuis ?? '')
      p.set('au', periode.jusqua)
    }
    if (vue !== 'rapport') p.set('vue', vue)
    return `/clients/${client.id}?${p.toString()}`
  }
  const faite = analyse?.etat === 'faite' ? analyse : null
  const attente = analyse?.etat === 'attente' && !interrompue(analyse)
  const preparer = iaActive() && !attente && (
    <form action={preparerAnalyseRapport}>
      {champsPeriode}
      <BoutonAnalyse attente="Un instant…" principal={!analyse}>
        {analyse ? 'Refaire le brouillon' : 'Préparer l’analyse'}
      </BoutonAnalyse>
    </form>
  )
  const actions = (
    <>
      {preparer}
      {faite && (
        <button type="submit" form="va-form" className={classeBouton('principal')}>
          <Icone nom="coche" />
          Valider pour le client
        </button>
      )}
    </>
  )
  // Le texte affiché dans les cases : celui que j'ai validé, sinon le brouillon de Nigrou ; revérifié sur le dossier.
  const affiche = faite ? reverifierRapport(faite.texte ?? faite.brouillon, faite.dossier) : null
  const doutes = affiche ? aVerifier(affiche) : 0
  const etat = (
    <>
      {retour === 'valide' && <Message genre="ok">Analyse validée : elle est dans le rapport du client, pour cette période.</Message>}
      {retour && retour !== 'valide' && <Message genre="erreur">{RETOURS[retour] ?? retour}</Message>}
      {analyse && (attente || interrompue(analyse) || analyse.etat === 'erreur' || faite) && (
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          {attente && (
            <>
              <RelireBientot />
              <Pastille genre="discret" icone="horloge">
                Nigrou écrit le brouillon, une à trois minutes…
              </Pastille>
            </>
          )}
          {faite &&
            (faite.texte ? (
              <Pastille genre="ok" icone="coche">
                Validée le {dateFr(jourDe(faite.valide_le ?? faite.cree_le))}
              </Pastille>
            ) : (
              <Pastille genre="attention" icone="alerte">
                Brouillon de Nigrou du {dateFr(jourDe(faite.cree_le))}, à valider
              </Pastille>
            ))}
          {faite &&
            (doutes === 0 ? (
              <Pastille genre="ok" icone="coche">
                Vérifié chez toi
              </Pastille>
            ) : (
              <Pastille genre="attention" icone="alerte">
                {doutes} chiffre{doutes > 1 ? 's' : ''} à vérifier
              </Pastille>
            ))}
          {validee && validee.id !== analyse.id && validee.valide_le && (
            <Pastille genre="discret" icone="cadenas">
              Le rapport garde la version validée le {dateFr(jourDe(validee.valide_le))}
            </Pastille>
          )}
        </div>
      )}
      {analyse && interrompue(analyse) && <Message genre="erreur">Le brouillon ne s’est pas terminé (le serveur a redémarré pendant que Nigrou écrivait). Refais-le.</Message>}
      {analyse?.etat === 'erreur' && <Message genre="erreur">{analyse.erreur || 'Le brouillon n’a pas abouti. Refais-le.'}</Message>}
    </>
  )
  const vueDemandee = un(sp.vue)
  const initiale: Vue = vueDemandee === 'analyse' || vueDemandee === 'recos' ? vueDemandee : faite && !faite.texte ? 'analyse' : 'rapport'
  return (
    <>
      {entete}
      <OngletsRapport
        key={faite && affiche ? faite.id : 'vide'}
        initiale={initiale}
        liens={{ rapport: lien('rapport'), analyse: lien('analyse'), recos: lien('recos') }}
        apercu={cadre}
        actions={actions}
        etat={etat}
        editeur={
          faite && affiche
            ? {
                action: validerAnalyseRapport,
                caches: { ...caches, id: faite.id },
                parties: affiche.parties,
                recos: affiche.recos,
                test: affiche.test,
                coutMoyen: affiche.cout_moyen,
              }
            : null
        }
      />
    </>
  )
}

// Le corps du rapport : les budgets de la période, puis ses campagnes avec leur total.
export function CorpsRapport({ ads, jour, bc }: { ads: MesAds; jour: string; bc: boolean }) {
  const chiffres = chiffresRapport(ads, bc)
  return (
    <>
      {chiffres && <Tuiles chiffres={chiffres} />}
      <CampagnesClient ads={ads} campagnes={ads.campagnes} jour={jour} vous={false} base="" filtres={lireFiltres({})} choix={{ prereglage: '', colonnes: [] }} rapport />
    </>
  )
}
