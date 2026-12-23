// Le rapport d'un client en PDF (onglet « Rapport », maquette validée le 17/12/2026) : A4 à l'italienne, le même contenu que
// le rapport de sa fiche, avec toutes ses campagnes. Noir sur blanc, à mon nom.
import { Document, Image as ImagePdf, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer'
import type { ReactElement } from 'react'
import { caseTotal, colonnesDuClient, colonnesTableauClient, ligneCampagne, texteCase, type Ensembles } from './colonnes-client'
import type { Chiffre } from '@/components/ui'
import type { MesAds } from './espace-client'

const ENCRE = '#1B1B1F'
const GRIS = '#66666E'
const FILET = '#E4E4E9'
const DOUX = '#F6F6F8'
const GRAS = 'Helvetica-Bold'

const s = StyleSheet.create({
  page: { paddingTop: 28, paddingHorizontal: 30, paddingBottom: 44, fontFamily: 'Helvetica', fontSize: 8, color: ENCRE },
  tete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  titre: { fontFamily: GRAS, fontSize: 16 },
  sous: { color: GRIS, fontSize: 9.5, marginTop: 3 },
  agence: { alignItems: 'flex-end', maxWidth: 220 },
  logo: { width: 90, height: 36, objectFit: 'contain', marginBottom: 4 },
  tuiles: { flexDirection: 'row', marginBottom: 16 },
  tuile: { flex: 1, borderWidth: 1, borderColor: FILET, borderRadius: 8, padding: 10, marginRight: 8 },
  valeur: { fontFamily: GRAS, fontSize: 14 },
  label: { fontSize: 9, marginTop: 3 },
  note: { fontSize: 7.5, color: GRIS, marginTop: 2 },
  section: { fontFamily: GRAS, fontSize: 11, marginBottom: 6 },
  ligne: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: FILET, paddingVertical: 5 },
  entete: { flexDirection: 'row', backgroundColor: DOUX, paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: FILET },
  total: { flexDirection: 'row', backgroundColor: DOUX, paddingVertical: 6 },
  nom: { width: 170, paddingRight: 6, paddingLeft: 4 },
  cell: { flex: 1, paddingHorizontal: 3 },
  droite: { textAlign: 'right' },
  th: { fontFamily: GRAS, fontSize: 7, color: GRIS },
  fort: { fontFamily: GRAS },
  petit: { fontSize: 6.5, color: GRIS, marginTop: 1 },
  pied: { position: 'absolute', bottom: 20, left: 30, right: 30, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: GRIS },
})

// Helvetica (police du PDF) n'a pas le signe moins « − » : il devient un tiret demi-cadratin. Les mots ne se coupent pas,
// sauf le nom d'une campagne (un seul long mot, sinon il déborde de sa colonne).
const ecrit = (t: string) => t.replace(/\u2212/g, '\u2013').replace(/\u202f/g, '\u00a0')
const entier = (mot: string) => [mot]

// « ensembles » : la couverture sans doublon des campagnes Meta, lue chez Meta, et celle des campagnes reliées à TikTok,
// lue chez TikTok (la ligne de total, comme celle de Meta).
export type DonneesRapportPdf = { client: string; periode: string; agence: string; logo?: string; chiffres: Chiffre[] | null; ads: MesAds; jour: string; ensembles?: Ensembles | null }

export function documentRapport(d: DonneesRapportPdf): ReactElement<DocumentProps> {
  const cles = colonnesDuClient({ prereglage: '', colonnes: [] }, d.ads.indicateurs_caches).cles
  const cols = colonnesTableauClient(cles)
  const lignes = d.ads.campagnes.map((c) => ligneCampagne(c, d.ads.budgets))
  return (
    <Document title={`Rapport de vos campagnes, ${d.client}`} author={d.agence} language="fr">
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.tete}>
          <View style={{ flexShrink: 1, paddingRight: 16 }}>
            <Text style={s.titre}>Rapport de vos campagnes</Text>
            <Text style={s.sous}>
              {d.client}, {d.periode}
            </Text>
          </View>
          <View style={s.agence}>
            {d.logo && <ImagePdf src={d.logo} style={s.logo} />}
            {d.agence && <Text style={[s.fort, { fontSize: 10 }]}>{d.agence}</Text>}
          </View>
        </View>

        {d.chiffres && (
          <View style={s.tuiles}>
            {d.chiffres.map((c, i) => (
              <View key={c.label} style={[s.tuile, i === d.chiffres!.length - 1 ? { marginRight: 0 } : {}]}>
                <Text style={s.valeur} hyphenationCallback={entier}>{ecrit(c.valeur)}</Text>
                <Text style={s.label} hyphenationCallback={entier}>{c.label}</Text>
                {c.note && (
                  <Text style={s.note} hyphenationCallback={entier}>
                    {ecrit(c.note)}
                  </Text>
                )}
              </View>
            ))}
          </View>
        )}

        <Text style={s.section}>Campagnes</Text>
        {lignes.length === 0 ? (
          <Text style={{ color: GRIS }}>Aucune campagne sur cette période.</Text>
        ) : (
          <View>
            <View style={s.entete} fixed>
              <Text style={[s.nom, s.th]}>Campagne</Text>
              {cols.map((col) => (
                <Text key={col.cle} style={[s.cell, s.th, col.droite ? s.droite : {}]} hyphenationCallback={entier}>
                  {col.nom}
                </Text>
              ))}
            </View>
            {lignes.map((l) => (
              <View key={l.c.id} style={s.ligne} wrap={false}>
                <View style={s.nom}>
                  <Text style={s.fort}>{l.c.nom}</Text>
                  <Text style={s.petit} hyphenationCallback={entier}>
                    {[l.c.plateforme, l.c.objectif, l.c.zone].filter(Boolean).join(', ')}
                  </Text>
                </View>
                {cols.map((col) => {
                  const t = texteCase(col.cle, l, d.jour)
                  return (
                    <View key={col.cle} style={s.cell}>
                      <Text style={[col.droite ? s.droite : {}, t?.fort ? s.fort : {}, !t || t.sourd ? { color: GRIS } : {}]} hyphenationCallback={entier}>
                        {t ? ecrit(t.haut) : '—'}
                      </Text>
                      {t?.bas && (
                        <Text style={[s.petit, col.droite ? s.droite : {}]} hyphenationCallback={entier}>
                          {ecrit(t.bas)}
                        </Text>
                      )}
                    </View>
                  )
                })}
              </View>
            ))}
            <View style={s.total} wrap={false}>
              <Text style={[s.nom, s.fort]}>{lignes.length > 1 ? `Total des ${lignes.length} campagnes` : 'Total de la campagne'}</Text>
              {cols.map((col) => {
                const t = caseTotal(col.cle, lignes, d.ensembles)
                return (
                  <View key={col.cle} style={s.cell}>
                    {t.genre === 'chiffres' &&
                      t.lignes.map((x) => (
                        <View key={`${x.haut} ${x.bas ?? ''}`} style={{ marginBottom: 2 }}>
                          <Text style={[t.sourd ? { color: GRIS } : s.fort, s.droite]} hyphenationCallback={entier}>
                            {ecrit(x.haut)}
                          </Text>
                          {x.bas && (
                            <Text style={[s.petit, s.droite]} hyphenationCallback={entier}>
                              {ecrit(x.bas)}
                            </Text>
                          )}
                        </View>
                      ))}
                    {t.genre === 'tiret' && <Text style={[s.droite, { color: GRIS }]}>—</Text>}
                  </View>
                )
              })}
            </View>
          </View>
        )}

        <View style={s.pied} fixed>
          <Text>{d.agence}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} sur ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}
