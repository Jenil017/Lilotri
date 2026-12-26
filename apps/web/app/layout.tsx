import type { Metadata, Viewport } from 'next';
import { Baloo_Bhai_2, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const baloo = Baloo_Bhai_2({
  subsets: ['latin', 'gujarati'],
  weight: ['600', '700', '800'],
  variable: '--font-baloo',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Lilotri · plant one tree a day on the map of Gujarat',
  description:
    'Plant one tree a day on the map of Gujarat. Water your neighbours’ trees, leave a local tip, watch your city turn green.',
  icons: { icon: '/icon.svg' },
  openGraph: {
    title: 'Lilotri · લીલોતરી',
    description: 'Plant one tree a day on the map of Gujarat.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: '#1e6b3f',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${baloo.variable}`}>
      <body className="font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
