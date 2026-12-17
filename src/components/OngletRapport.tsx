import { ActionsRapport } from '@/components/ActionsRapport'
import { CampagnesClient, lireFiltres } from '@/components/CampagnesClient'
import { ChoixDates } from '@/components/ChoixDates'
import { Tuiles } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { lireProfil } from '@/lib/donnees'
import type { MesAds } from '@/lib/espace-client'
import { periodeDe } from '@/lib/periodes'
import { chiffresRapport, direPeriode, lireRapport, numeroWhatsApp } from '@/lib/rapport'
import type { Client } from '@/lib/types'

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : Array.isArray(v) ? (v[0] ?? '') : '')

// L'onglet « Rapport » de la fiche d'un client sans accès (maquette validée le 17/12/2026) : la période, puis le rapport
// tel qu'il le recevra.
export async function OngletRapport({ client, sp }: { client: Client; sp: Record<string, string | string[] | undefined> }) {
  const jour = aujourdhui()
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au), jour)
  const [ads, profil] = await Promise.all([lireRapport(client.id, periode, jour), lireProfil()])
  return (
    <>
      <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 12 }}>
        <ChoixDates chemin={`/clients/${client.id}`} autres="onglet=rapport" cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={jour} />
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
      </div>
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
      </div>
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
