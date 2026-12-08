'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import { annulerOrdre, confirmerOrdre, historiqueNigrou, parlerANigrou, proposerPause, type Message } from '@/app/(app)/nigrou/actions'
import { Icone } from './ui'
import { TeteNigrou } from './TeteNigrou'

const ECRANS: [RegExp, string][] = [
  [/^\/media-buying/, 'Media buying'],
  [/^\/media-planning/, 'Media planning'],
  [/^\/clients\/[^/]+\/budgets/, 'Plan d’un bon de commande'],
  [/^\/clients/, 'Clients'],
  [/^\/factures/, 'Factures'],
  [/^\/devis/, 'Devis'],
  [/^\/tresorerie/, 'Trésorerie'],
  [/^\/mes-informations\/meta/, 'Meta'],
  [/^\/nigrou/, 'Nigrou'],
  [/^\/tableau-de-bord/, 'Tableau de bord'],
]
export const ecranDe = (chemin: string) => ECRANS.find(([r]) => r.test(chemin))?.[1] ?? ''

function Pastille({ texte }: { texte: string }) {
  const on = texte === 'Active'
  return (
    <span className={`nigrou-etat${on ? ' on' : ''}`}>
      <span className="point" />
      {texte}
    </span>
  )
}

// La conversation avec Nigrou : la même dans le widget et sur sa page.
export function ConversationNigrou({ chemin, suggestions = [], compacte = false }: { chemin: string; suggestions?: string[]; compacte?: boolean }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [texte, setTexte] = useState('')
  const [enCours, demarrer] = useTransition()
  const fin = useRef<HTMLDivElement>(null)
  useEffect(() => {
    demarrer(async () => setMessages(await historiqueNigrou()))
  }, [])
  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' })
  }, [messages])
  const envoyer = (t: string) => {
    if (!t.trim()) return
    setTexte('')
    setMessages((m) => [...m, { id: `local-${Date.now()}`, qui: 'moi', texte: t, carte: null, cree_le: new Date().toISOString() }])
    demarrer(async () => setMessages(await parlerANigrou(t, chemin)))
  }
  const ecran = ecranDe(chemin)
  return (
    <div className={`nigrou-conversation${compacte ? ' compacte' : ''}`}>
      <div className="nigrou-fil">
        {ecran && <span className="nigrou-ecran">Tu es sur l’écran {ecran}</span>}
        {messages.length === 0 && !enCours && <p className="sous" style={{ textAlign: 'center' }}>Pose-lui une question, ou donne-lui un ordre : « Mets … en pause ».</p>}
        {messages.map((m) =>
          m.qui === 'moi' ? (
            <div key={m.id} className="nigrou-moi">
              {m.texte}
            </div>
          ) : (
            <div key={m.id} className="nigrou-lui">
              <TeteNigrou taille={26} />
              <div className="nigrou-bulle">
                {m.carte?.type === 'ordre' && m.carte.etat === 'fait' ? (
                  <p className="fort" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="nigrou-ok">
                      <Icone nom="coche" taille={14} />
                    </span>
                    C’est fait.
                  </p>
                ) : null}
                {m.texte && <p style={{ whiteSpace: 'pre-line' }}>{m.texte}</p>}
                {m.carte?.type === 'reponse' && m.carte.sources.length > 0 && (
                  <div className="nigrou-sources">
                    <span>D’où ça vient :</span>
                    {m.carte.sources.map((s) => (
                      <span key={s} className="nigrou-source">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
                {m.carte?.type === 'refus' && (
                  <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
                    {m.carte.proposer === 'pause' && m.carte.cible && (
                      <button type="button" className="nigrou-bouton" onClick={() => demarrer(async () => setMessages(await proposerPause((m.carte as { cible: NonNullable<Extract<Message['carte'], { type: 'refus' }>['cible']> }).cible)))}>
                        Mettre en pause
                      </button>
                    )}
                    <Link href="/nigrou#droits" className="nigrou-bouton">
                      Voir ses droits
                    </Link>
                  </div>
                )}
                {m.carte?.type === 'ordre' && (
                  <div className="nigrou-carte">
                    <span className="petit fort">Ce qui {m.carte.etat === 'fait' ? 'a changé' : 'va changer'}</span>
                    <dl>
                      <dt>{m.carte.cible.niveau === 'campagne' ? 'Campagne' : m.carte.cible.niveau === 'adset' ? 'Ad set' : 'Pub'}</dt>
                      <dd>{m.carte.cible.nom}</dd>
                      {m.carte.cible.adset && (
                        <>
                          <dt>Ad set</dt>
                          <dd>{m.carte.cible.adset}</dd>
                        </>
                      )}
                      {m.carte.cible.campagne && (
                        <>
                          <dt>Campagne</dt>
                          <dd>{m.carte.cible.campagne}</dd>
                        </>
                      )}
                    </dl>
                    <div className="nigrou-changement">
                      <span className="petit">{m.carte.action === 'budget' ? 'Budget' : m.carte.action === 'renommer' ? 'Nom' : 'Diffusion'}</span>
                      {m.carte.action === 'pause' || m.carte.action === 'relancer' ? (
                        <>
                          <Pastille texte={m.carte.avant} />›<Pastille texte={m.carte.apres} />
                        </>
                      ) : (
                        <span>
                          {m.carte.avant} › <b>{m.carte.apres}</b>
                        </span>
                      )}
                    </div>
                    {m.carte.etat === 'attente' && (
                      <>
                        <p className="petit">Ne change pas : le reste de ses réglages{m.carte.cible.niveau !== 'ad' ? ' et ses pubs' : ''}.</p>
                        <div className="ligne" style={{ gap: 8 }}>
                          <button type="button" className="nigrou-bouton noir" disabled={enCours} onClick={() => demarrer(async () => setMessages(await confirmerOrdre(m.id)))}>
                            Confirmer
                          </button>
                          <button type="button" className="nigrou-bouton" disabled={enCours} onClick={() => demarrer(async () => setMessages(await annulerOrdre(m.id)))}>
                            Annuler
                          </button>
                        </div>
                      </>
                    )}
                    {m.carte.etat === 'annule' && <p className="petit">Annulé{m.carte.message && m.carte.message !== m.texte ? ` : ${m.carte.message}` : ''}.</p>}
                    {m.carte.etat === 'erreur' && <p className="petit erreur-champ">{m.carte.message}</p>}
                  </div>
                )}
              </div>
            </div>
          ),
        )}
        {enCours && <p className="sous petit">Nigrou réfléchit…</p>}
        <div ref={fin} />
      </div>
      {suggestions.length > 0 && (
        <div className="nigrou-suggestions">
          {suggestions.map((s) => (
            <button key={s} type="button" className="nigrou-bouton" onClick={() => envoyer(s)} disabled={enCours}>
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="nigrou-saisie"
        onSubmit={(e) => {
          e.preventDefault()
          envoyer(texte)
        }}
      >
        <input value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Écris à Nigrou" aria-label="Écris à Nigrou" maxLength={1000} />
        <button type="submit" aria-label="Envoyer" disabled={enCours || !texte.trim()}>
          <Icone nom="envoi" />
        </button>
      </form>
    </div>
  )
}
