import { FormatMontants } from '@/components/FormatMontants'
import { GardeFormulaires } from '@/components/GardeFormulaires'
import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/inter'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Rubis', template: '%s · Rubis' },
  description: 'Devis, factures et paiements',
  // Outil privé : pas d'indexation.
  robots: { index: false, follow: false },
  // Installé sur un iPhone : plein écran, nom sous l'icône.
  appleWebApp: { capable: true, title: 'Rubis', statusBarStyle: 'default' },
}

export const viewport: Viewport = {
  themeColor: '#f1f1f4',
  // Le contenu passe sous la barre du bas et l'encoche ; les marges de sécurité sont gérées en CSS.
  viewportFit: 'cover',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="fr">
      <body>
        {children}
        <FormatMontants />
        <GardeFormulaires />
      </body>
    </html>
  )
}
