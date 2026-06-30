import type { Metadata } from 'next'
import './globals.css'
export const metadata: Metadata = {
  title: 'Tapered Label Generator',
  description: 'Interactive tapered label geometry tool — replica of the OnlineLabels tapered label generator',
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
