import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import {Manrope} from 'next/font/google'
import './globals.css'

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'MédiCab — Votre espace médical',
  description: 'Créez votre espace MédiCab et accédez simplement à votre cabinet médical.',
  generator: 'v0.app',
  icons: {
    icon: [{url: '/icon.svg', type: 'image/svg+xml'}],
    apple: [{url: '/icon.svg', type: 'image/svg+xml'}],
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="fr">
      <body className={`${manrope.variable} antialiased`}>
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
