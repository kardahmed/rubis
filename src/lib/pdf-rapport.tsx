// Le rapport d'un client en PDF (onglet « Rapport », maquette validée le 17/12/2026) : A4 à l'italienne, le même contenu que
// le rapport de sa fiche, avec toutes ses campagnes. Noir sur blanc, à mon nom.
import { Document, Image as ImagePdf, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer'
import type { ReactElement } from 'react'
import { caseTotal, colonnesDuClient, colonnesTableauClient, ligneCampagne, texteCase, type Ensembles } from './colonnes-client'
import type { Chiffre } from '@/components/ui'
import type { MesAds } from './espace-client'
import { da, nombre } from './format'
import { vueAnalyse, type TexteAnalyse } from './rapport-analyse-base'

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
  // L'analyse et les recommandations validées (maquette validée le 27/12/2026).
  grille: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  partie: { width: '48.5%', borderTopWidth: 1, borderTopColor: FILET, paddingTop: 7, marginBottom: 10 },
  nomPartie: { fontFamily: GRAS, fontSize: 7, color: GRIS, marginBottom: 3 },
  titrePartie: { fontFamily: GRAS, fontSize: 9.5, lineHeight: 1.3, marginBottom: 3 },
  detail: { fontSize: 8, lineHeight: 1.45 },
  reco: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 9 },
  num: { width: 15, height: 15, borderRadius: 7.5, backgroundColor: ENCRE, alignItems: 'center', justifyContent: 'center', marginRight: 9 },
  chiffreNum: { color: '#FFFFFF', fontFamily: GRAS, fontSize: 7.5 },
})

// Helvetica (police du PDF) n'a pas le signe moins « − » : il devient un tiret demi-cadratin ; ni « ≈ » : il s'écrit « environ »
// (vu le 27/12/2026 : « ≈ » sortait en « H »). Les mots ne se coupent pas, sauf le nom d'une campagne (un seul long mot,
// sinon il déborde de sa colonne).
const ecrit = (t: string) => t.replace(/\u2212/g, '\u2013').replace(/\u202f/g, '\u00a0').replace(/≈[\s\u00a0]?/g, 'environ\u00a0').replace(/≥[\s\u00a0]?/g, 'au moins ').replace(/≤[\s\u00a0]?/g, 'au plus ').replace(/→/g, '–')
const entier = (mot: string) => [mot]

// « ensembles » : la couverture sans doublon des campagnes Meta, lue chez Meta, et celle des campagnes reliées à TikTok,
// lue chez TikTok (la ligne de total, comme celle de Meta).
// « analyse » : l'analyse validée qui couvre la période, et sa propre période en clair. Absente : le rapport s'arrête aux campagnes.
// « analyses » : à sa place, celles de plusieurs sociétés (rapport d'un groupe téléchargé depuis son espace, « toutes les
// sociétés », 27/12/2026), chacune sous le nom de sa société.
export type DonneesRapportPdf = {
  client: string
  periode: string
  agence: string
  logo?: string
  chiffres: Chiffre[] | null
  ads: MesAds
  jour: string
  ensembles?: Ensembles | null
  analyse?: { texte: TexteAnalyse; periode: string } | null
  analyses?: { client: string; texte: TexteAnalyse; periode: string }[]
}

function Tete({ d, periode }: { d: DonneesRapportPdf; periode: string }) {
  return (
    <View style={s.tete}>
      <View style={{ flexShrink: 1, paddingRight: 16 }}>
        <Text style={s.titre}>Rapport de vos campagnes</Text>
        <Text style={s.sous}>
          {d.client}, {periode}
        </Text>
      </View>
      <View style={s.agence}>
        {d.logo && <ImagePdf src={d.logo} style={s.logo} />}
        {d.agence && <Text style={[s.fort, { fontSize: 10 }]}>{d.agence}</Text>}
      </View>
    </View>
  )
}

function TuilesPdf({ chiffres }: { chiffres: Pick<Chiffre, 'label' | 'valeur' | 'note'>[] }) {
  return (
    <View style={s.tuiles}>
      {chiffres.map((c, i) => (
        <View key={c.label} style={[s.tuile, i === chiffres.length - 1 ? { marginRight: 0 } : {}]}>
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
  )
}

function Pied({ agence }: { agence: string }) {
  return (
    <View style={s.pied} fixed>
      <Text>{agence}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} sur ${totalPages}`} />
    </View>
  )
}

// Les deux pages de l'analyse validée : « Analyse de vos campagnes » (les chiffres de tête et ses parties, sur deux colonnes),
// puis « Nos recommandations » (le budget à tester, les recommandations dans l'ordre, les audiences et leurs résultats attendus).
function PagesAnalyse({ d, texte, periode }: { d: DonneesRapportPdf; texte: TexteAnalyse; periode: string }) {
  const v = vueAnalyse(texte)
  const attendusTitre = v.tuilesRecos[1]?.label ?? 'Résultats attendus'
  return (
    <>
      {v.parties.length > 0 && (
        <Page size="A4" orientation="landscape" style={s.page}>
          <Tete d={d} periode={periode} />
          {v.tuiles.length > 0 && <TuilesPdf chiffres={v.tuiles} />}
          <Text style={s.section}>Analyse de vos campagnes</Text>
          <View style={s.grille}>
            {v.parties.map((p) => (
              <View key={p.cle} style={s.partie} wrap={false}>
                <Text style={s.nomPartie}>{p.nom}</Text>
                <Text style={s.titrePartie}>{ecrit(p.titre)}</Text>
                {p.detail && <Text style={s.detail}>{ecrit(p.detail)}</Text>}
              </View>
            ))}
          </View>
          <Pied agence={d.agence} />
        </Page>
      )}
      {(v.recos.length > 0 || v.audiences.length > 0) && (
        <Page size="A4" orientation="landscape" style={s.page}>
          <Tete d={d} periode={periode} />
          {v.tuilesRecos.length > 0 && <TuilesPdf chiffres={v.tuilesRecos} />}
          {v.recos.length > 0 && <Text style={s.section}>Nos recommandations</Text>}
          {v.recos.map((r, i) => (
            <View key={i} style={s.reco} wrap={false}>
              <View style={s.num}>
                <Text style={s.chiffreNum}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.titrePartie}>{ecrit(r.titre)}</Text>
                {r.pourquoi && <Text style={s.detail}>{ecrit(r.pourquoi)}</Text>}
              </View>
            </View>
          ))}
          {v.audiences.length > 0 && (
            <View wrap={false} style={{ marginTop: 8 }}>
              <Text style={s.section}>{v.audiences.length > 1 ? `Les ${v.audiences.length} audiences à tester` : 'L’audience à tester'}</Text>
              <View style={s.entete}>
                <Text style={[s.th, { flex: 1, paddingLeft: 4 }]}>Audience à tester</Text>
                <Text style={[s.th, { width: 100 }]}>Plateforme</Text>
                <Text style={[s.th, s.droite, { width: 110 }]}>Budget</Text>
                <Text style={[s.th, s.droite, { width: 110, paddingRight: 4 }]}>{attendusTitre}</Text>
              </View>
              {v.audiences.map((a, i) => (
                <View key={i} style={s.ligne}>
                  <Text style={[s.fort, { flex: 1, paddingLeft: 4 }]}>{ecrit(a.nom)}</Text>
                  <Text style={{ width: 100 }}>{a.plateforme}</Text>
                  <Text style={[s.droite, { width: 110 }]}>{ecrit(da(a.budget))}</Text>
                  <Text style={[s.droite, s.fort, { width: 110, paddingRight: 4 }]}>{a.attendus === null ? '—' : ecrit(`≈\u00a0${nombre(a.attendus)}`)}</Text>
                </View>
              ))}
              {v.audiences.length > 1 && (
                <View style={s.total}>
                  <Text style={[s.fort, { flex: 1, paddingLeft: 4 }]}>Total</Text>
                  <Text style={{ width: 100 }} />
                  <Text style={[s.droite, s.fort, { width: 110 }]}>{ecrit(da(v.total))}</Text>
                  <Text style={[s.droite, s.fort, { width: 110, paddingRight: 4 }]}>{v.totalAttendus === null ? '—' : ecrit(`≈\u00a0${nombre(v.totalAttendus)}`)}</Text>
                </View>
              )}
              {texte.cout_moyen && <Text style={[s.note, { marginTop: 6 }]}>Le test donne le vrai coût de ces {texte.cout_moyen.resultats}.</Text>}
            </View>
          )}
          <Pied agence={d.agence} />
        </Page>
      )}
    </>
  )
}

export function documentRapport(d: DonneesRapportPdf): ReactElement<DocumentProps> {
  const cles = colonnesDuClient({ prereglage: '', colonnes: [] }, d.ads.indicateurs_caches).cles
  const cols = colonnesTableauClient(cles)
  const lignes = d.ads.campagnes.map((c) => ligneCampagne(c, d.ads.budgets))
  return (
    <Document title={`Rapport de vos campagnes, ${d.client}`} author={d.agence} language="fr">
      <Page size="A4" orientation="landscape" style={s.page}>
        <Tete d={d} periode={d.periode} />

        {d.chiffres && <TuilesPdf chiffres={d.chiffres} />}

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

        <Pied agence={d.agence} />
      </Page>
      {(d.analyses ?? (d.analyse ? [{ client: d.client, ...d.analyse }] : [])).map((a, i) => (
        <PagesAnalyse key={i} d={{ ...d, client: a.client }} texte={a.texte} periode={a.periode} />
      ))}
    </Document>
  )
}
