'use client'

// Les fenêtres des prêts : nouveau prêt et remboursement. Maquette validée le 06/12/2026.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { creerPret, rembourser } from '@/app/(app)/prets/actions'
import type { Pret } from '@/lib/prets'
import { enDeviseCompte, pourChamp, UNITE, type DeviseCompte } from '@/lib/tresorerie'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

const REMARQUE = 'Le prêt sort de ton argent à toi : il ne compte ni dans ton chiffre d’affaires, ni dans l’argent du travail.'

function Actions({ label, enCours }: { label: string; enCours: boolean }) {
  return (
    <div className="actions">
      <Link href="/prets" className={classeBouton()}>
        Annuler
      </Link>
      <button type="submit" className={classeBouton('principal')} disabled={enCours}>
        <Icone nom="coche" />
        {label}
      </button>
    </div>
  )
}

function FormulaireNouveau() {
  const [etat, action, enCours] = useActionState(creerPret, {})
  const v = etat.valeurs
  const [devise, setDevise] = useState<DeviseCompte>((v?.devise as DeviseCompte) || 'DZD')
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Nouveau prêt</h1>
        <p className="sous">De l’argent que tu prêtes à quelqu’un.</p>
      </div>
      <form action={action}>
        <div className="rangee">
          <Champ id="qui" label="À qui" taille="plein" defaultValue={v?.qui} maxLength={120} required />
        </div>
        <Segment
          nom="devise"
          label="Monnaie"
          options={[
            ['DZD', 'DA'],
            ['USD', 'Dollars'],
            ['EUR', 'Euros'],
          ]}
          valeur={devise}
          surChoix={(d) => setDevise(d as DeviseCompte)}
        />
        <div className="rangee">
          <Champ id="montant" label="Montant" droite inputMode="decimal" unite={UNITE[devise]} defaultValue={v?.montant} required />
          <Champ id="date" label="Prêté le (facultatif)" type="date" defaultValue={v?.date} />
        </div>
        <div className="rangee">
          <Champ id="note" label="Note (facultatif)" taille="plein" defaultValue={v?.note} maxLength={240} />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>{REMARQUE}</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions label="Enregistrer le prêt" enCours={enCours} />
      </form>
    </>
  )
}

export function FormNouveauPret() {
  return (
    <ANeuf>
      <FormulaireNouveau />
    </ANeuf>
  )
}

function FormulaireRemboursement({ pret, jour }: { pret: Pret; jour: string }) {
  const [etat, action, enCours] = useActionState(rembourser, {})
  const v = etat.valeurs
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Remboursement</h1>
        <p className="sous">{pret.qui} te rend de l’argent.</p>
      </div>
      <form action={action}>
        <input type="hidden" name="pret" value={pret.id} />
        <div className="encart">
          <span className="fort">Reste à rendre</span>
          <span className="montant">{enDeviseCompte(pret.reste, pret.devise)}</span>
        </div>
        <div className="rangee">
          <Champ
            id="montant"
            label="Montant rendu"
            droite
            inputMode="decimal"
            unite={UNITE[pret.devise]}
            defaultValue={v?.montant ?? pourChamp(pret.reste, pret.devise)}
            required
          />
          <Champ id="date" label="Date" type="date" defaultValue={v?.date ?? jour} required />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>On peut te rendre en plusieurs fois : chaque remboursement baisse ce qui reste. Quand tout est rendu, le prêt passe dans « Remboursés ».</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions label="Enregistrer le remboursement" enCours={enCours} />
      </form>
    </>
  )
}

export function FormRemboursement(props: { pret: Pret; jour: string }) {
  return (
    <ANeuf>
      <FormulaireRemboursement {...props} />
    </ANeuf>
  )
}
