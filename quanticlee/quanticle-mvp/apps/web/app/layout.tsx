import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Quanticle - Biotech Research & Protocol Simulation',
  description: 'AI-powered protocol generator for research',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
