import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormStatutDemande } from '@/components/DemandesSite'
import { Icone } from '@/components/ui'
import { ETATS_DEMANDE, lireDemandeSite, quandFr } from '@/lib/demandes-site'

export const metadata: Metadata = { title: 'Demande du site' }

// WhatsApp veut le numéro sans signe : 0542… devient 213542…, +213… et 00213… perdent leur préfixe.
const numeroWhatsapp = (t: string) => {
  const n = t.replace(/[^\d+]/g, '').replace(/^\+|^00/, '')
  return /^0\d{9}$/.test(n) ? `213${n.slice(1)}` : n
}

export default async function Demande({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await lireDemandeSite(id)
  if (!d) notFound()
  return (
    <>
      <div className="demande-tete">
        <div>
          <h1>{d.nom}</h1>
          {d.societe && <p className="sous">{d.societe}</p>}
        </div>
        <Link href="/demandes-site" data-retour="" className="btn-icone" aria-label="Fermer">
          <Icone nom="croix" taille={20} />
        </Link>
      </div>
      <div className="demande-contacts">
        {d.telephone && (
          <a href={`https://wa.me/${numeroWhatsapp(d.telephone)}`} target="_blank" rel="noopener noreferrer" className="bloc">
            <Icone nom="whatsapp" taille={20} />
            <span className="deux-lignes">
              <span className="petit">WhatsApp</span>
              <span className="fort">{d.telephone}</span>
            </span>
          </a>
        )}
        {d.email && (
          <a href={`mailto:${encodeURIComponent(d.email).replace('%40', '@')}`} className="bloc">
            <Icone nom="envoi" taille={20} />
            <span className="deux-lignes">
              <span className="petit">E-mail</span>
              <span className="fort">{d.email}</span>
            </span>
          </a>
        )}
      </div>
      <div className="bloc demande-details">
        <div className="demande-reperes">
          <span className="deux-lignes">
            <span className="petit">Besoin</span>
            <span className="fort">{d.besoin || 'Non précisé'}</span>
          </span>
          <span className="deux-lignes">
            <span className="petit">Reçue le</span>
            <span className="fort">{quandFr(d.created_at)}</span>
          </span>
        </div>
        {d.message && (
          <span className="deux-lignes">
            <span className="petit">Message</span>
            <span className="demande-texte">{d.message}</span>
          </span>
        )}
      </div>
      {d.reponses.length > 0 && (
        <section className="bloc demande-reponses" aria-label="Ses réponses" tabIndex={0}>
          {d.reponses.map((r, i) => (
            <span key={i} className="deux-lignes">
              <span className="petit">{r.question}</span>
              <span className="demande-texte">{r.reponse}</span>
            </span>
          ))}
        </section>
      )}
      <FormStatutDemande id={d.id} etat={d.etat} etats={ETATS_DEMANDE.map(({ valeur, label }) => ({ valeur, label }))} clientId={d.client_id} />
    </>
  )
}
