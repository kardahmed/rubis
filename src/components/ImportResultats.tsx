'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { importerResultats } from '@/app/(app)/ads/actions'
import { nombre } from '@/lib/format'
import type { ComptePub } from '@/lib/types'
import { Champ, Icone, Message, classeBouton } from './ui'

// Une ad du plan média, avec son nom composé : c'est lui qui fait le lien avec le fichier.
export type AdConnue = { id: string; nom: string; compte_id: string; campagne: string; resultats: string }
type LigneFichier = { nom: string; resultat: number; depense: number }

// Lit un fichier CSV exporté du gestionnaire de publicités : séparateur virgule, point-virgule ou tabulation, guillemets gérés.
function lireCsv(texte: string): string[][] {
  const propre = texte.replace(/^﻿/, '')
  const entete = propre.split(/\r?\n/, 1)[0] ?? ''
  const sep = [',', ';', '\t'].sort((a, b) => entete.split(b).length - entete.split(a).length)[0]
  const lignes: string[][] = []
  let cellule = ''
  let ligne: string[] = []
  let entreGuillemets = false
  for (let i = 0; i < propre.length; i += 1) {
    const c = propre[i]
    if (entreGuillemets) {
      if (c === '"' && propre[i + 1] === '"') {
        cellule += '"'
        i += 1
      } else if (c === '"') entreGuillemets = false
      else cellule += c
    } else if (c === '"') entreGuillemets = true
    else if (c === sep) {
      ligne.push(cellule)
      cellule = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && propre[i + 1] === '\n') i += 1
      ligne.push(cellule)
      cellule = ''
      if (ligne.some((x) => x.trim())) lignes.push(ligne)
      ligne = []
    } else cellule += c
  }
  ligne.push(cellule)
  if (ligne.some((x) => x.trim())) lignes.push(ligne)
  return lignes
}

// « 1 234,56 », « 1,234.56 », « 50000 » : le dernier point ou la dernière virgule suivi de 1 ou 2 chiffres est la décimale.
function lireNombre(v: string) {
  const s = (v ?? '').replace(/[^\d.,-]/g, '')
  if (!s) return 0
  const m = s.match(/[.,](\d{1,2})$/)
  const entier = (m ? s.slice(0, -m[0].length) : s).replace(/[.,]/g, '')
  const n = Number(`${entier || '0'}${m ? `.${m[1]}` : ''}`)
  return Number.isFinite(n) && n > 0 ? n : 0
}

// Colonnes reconnues dans l'en-tête : le nom de l'ad, le résultat, le montant dépensé.
const sans = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
function trouverColonnes(entete: string[]) {
  const e = entete.map(sans)
  const nom = e.findIndex((h) => /^(ad name|nom de la publicite|nom de l.annonce|ad|publicite|annonce)$/.test(h) || /ad name|nom de la pub|nom de l.annonce/.test(h))
  const resultat = e.findIndex((h) => /^(results|resultats|resultat|result)$/.test(h))
  const depense = e.findIndex((h) => /amount spent|montant depense|^spend$|^cout$|^cost$|^depense$/.test(h))
  return { nom, resultat, depense }
}

export function ImportResultats({ comptes, ads, jour }: { comptes: ComptePub[]; ads: AdConnue[]; jour: string }) {
  const [compteId, setCompteId] = useState(comptes.length === 1 ? comptes[0].id : '')
  const [date, setDate] = useState(jour)
  const [fichier, setFichier] = useState('')
  const [table, setTable] = useState<string[][]>([])
  const [colonnes, setColonnes] = useState({ nom: -1, resultat: -1, depense: -1 })
  const [liens, setLiens] = useState<Record<number, string>>({})
  const [message, setMessage] = useState<{ genre: 'ok' | 'erreur'; texte: string } | null>(null)
  const [enCours, lancer] = useTransition()

  const compte = comptes.find((c) => c.id === compteId)
  const duCompte = useMemo(() => ads.filter((a) => a.compte_id === compteId), [ads, compteId])
  const entete = table[0] ?? []
  const complet = colonnes.nom >= 0 && colonnes.resultat >= 0 && colonnes.depense >= 0
  const lignes: LigneFichier[] = complet
    ? table
        .slice(1)
        .map((l) => ({ nom: (l[colonnes.nom] ?? '').trim(), resultat: Math.round(lireNombre(l[colonnes.resultat] ?? '')), depense: lireNombre(l[colonnes.depense] ?? '') }))
        .filter((l) => l.nom)
    : []
  // Le nom de l'ad fait le lien. Une ad au nom inconnu se relie à la main, ou ne s'importe pas.
  const reconnue = (l: LigneFichier) => duCompte.find((a) => a.nom.toLowerCase() === l.nom.toLowerCase())
  const cible = (l: LigneFichier, i: number) => reconnue(l)?.id ?? liens[i] ?? ''
  const aImporter = lignes.map((l, i) => ({ ad: cible(l, i), resultat: l.resultat, depense: l.depense })).filter((l) => l.ad)
  const campagnes = new Set(aImporter.map((l) => duCompte.find((a) => a.id === l.ad)?.campagne))
  const devise = compte ? (compte.devise.toLowerCase() === 'dollar' ? '$' : compte.devise) : ''

  async function choisirFichier(f: File | undefined) {
    setMessage(null)
    if (!f) return
    const lu = lireCsv(await f.text())
    setFichier(f.name)
    setTable(lu)
    setColonnes(trouverColonnes(lu[0] ?? []))
    setLiens({})
  }

  function importer() {
    setMessage(null)
    lancer(async () => {
      const r = await importerResultats(compteId, date, aImporter)
      setMessage(r.erreur ? { genre: 'erreur', texte: r.erreur } : { genre: 'ok', texte: r.ok ?? 'Résultats importés.' })
      if (!r.erreur) {
        setTable([])
        setFichier('')
      }
    })
  }

  const choixColonne = (cle: 'nom' | 'resultat' | 'depense', label: string) => (
    <div className="champ">
      <label htmlFor={`col-${cle}`}>{label}</label>
      <select id={`col-${cle}`} className="choix" value={colonnes[cle]} onChange={(e) => setColonnes({ ...colonnes, [cle]: Number(e.target.value) })}>
        <option value={-1}>Choisir la colonne</option>
        {entete.map((h, i) => (
          <option key={i} value={i}>
            {h || `Colonne ${i + 1}`}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <>
      <div>
        <h1>Importer des résultats</h1>
        <p className="sous">Depuis un fichier CSV exporté du gestionnaire de publicités, une ligne par ad.</p>
      </div>
      <div className="rangee">
        <div className="champ">
          <label htmlFor="compte">Plateforme et compte</label>
          <select id="compte" className="choix" value={compteId} onChange={(e) => setCompteId(e.target.value)}>
            <option value="">Choisir le compte du fichier</option>
            {comptes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.plateforme}, {c.nom}, en {c.devise.toLowerCase() === 'dollar' ? 'dollars' : c.devise}
              </option>
            ))}
          </select>
        </div>
        <Champ id="jusquau" label="Résultats jusqu’au" taille="court" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div className="champ">
        <label htmlFor="fichier">Fichier CSV{fichier ? ` : ${fichier}` : ''}</label>
        <input id="fichier" type="file" accept=".csv,text/csv,text/plain" onChange={(e) => choisirFichier(e.target.files?.[0])} />
      </div>
      {table.length > 0 && !complet && (
        <>
          <Message genre="erreur">Je ne reconnais pas toutes les colonnes de ce fichier. Dis-moi lesquelles lire.</Message>
          <div className="rangee">
            {choixColonne('nom', 'Nom de l’ad')}
            {choixColonne('resultat', 'Résultat')}
            {choixColonne('depense', 'Dépensé')}
          </div>
        </>
      )}
      {lignes.length > 0 && !compte && <Message genre="erreur">Choisis le compte pub de ce fichier : c’est lui qui dit sa devise et ses campagnes.</Message>}
      {lignes.length > 0 && compte && (
        <>
          <div className="tableau bloc">
            <table style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col">Ad du fichier</th>
                  <th scope="col" className="num">
                    Résultat
                  </th>
                  <th scope="col" className="num">
                    Dépensé
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => {
                  const ad = reconnue(l)
                  return (
                    <tr key={i}>
                      <td>
                        <div className="deux-lignes" style={{ alignItems: 'flex-start' }}>
                          <span className="fort" style={{ overflowWrap: 'anywhere' }}>
                            {l.nom}
                          </span>
                          {ad ? (
                            <span className="petit" style={{ color: 'var(--vert)', fontWeight: 600 }}>
                              Reconnue
                            </span>
                          ) : (
                            <select aria-label={`Relier ${l.nom} à une ad`} className="choix" value={liens[i] ?? ''} onChange={(e) => setLiens({ ...liens, [i]: e.target.value })}>
                              <option value="">Nom inconnu : ne pas importer</option>
                              {duCompte.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.nom}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td className="num">{nombre(l.resultat)}</td>
                      <td className="num">
                        {l.depense.toFixed(2).replace('.', ',')} {devise}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="petit">
            {aImporter.length} {aImporter.length > 1 ? 'ads à importer' : 'ad à importer'} sur {lignes.length}, dans {campagnes.size} {campagnes.size > 1 ? 'campagnes' : 'campagne'}.
          </p>
        </>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Le nom de l’ad fait le lien : il contient celui de sa campagne et de son ad set. Une ad au nom inconnu n’est pas importée tant qu’elle n’est pas reliée.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Le fichier donne le cumul à sa date : il remplace le résultat et le dépensé de chaque ad. Rubis fait ensuite le total par ad set, puis par campagne.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Le dépensé est ramené au dollar avec le taux du compte.</span>
      </p>
      {message && <Message genre={message.genre}>{message.texte}</Message>}
      <div className="actions">
        <Link href="/campagnes" className={classeBouton()}>
          Fermer
        </Link>
        <button type="button" className={classeBouton('principal')} onClick={importer} disabled={enCours || !compte || aImporter.length === 0}>
          <Icone nom="coche" />
          Importer {aImporter.length || ''} {aImporter.length > 1 ? 'ads' : 'ad'}
        </button>
      </div>
    </>
  )
}
