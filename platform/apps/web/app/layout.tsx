import type { Metadata, Viewport } from 'next';
import { Fraunces, IBM_Plex_Mono, Noto_Sans_Georgian, Noto_Serif_Georgian, Outfit } from 'next/font/google';
import './globals.css';

const display = Fraunces({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-display',
  display: 'swap',
});

const serifKa = Noto_Serif_Georgian({
  subsets: ['georgian'],
  weight: ['500', '700'],
  variable: '--font-display-ka',
  display: 'swap',
});

const body = Outfit({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const sansKa = Noto_Sans_Georgian({
  subsets: ['georgian'],
  weight: ['400', '500', '600'],
  variable: '--font-body-ka',
  display: 'swap',
});

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Derivative.ge — ხაზინა, რისკები, დერივატივები',
    template: '%s · Derivative.ge',
  },
  description:
    'სავალუტო ჰეჯირების პლატფორმა იურიდიული პირებისთვის: ინვოისები, ვალუტის ექსპოზიცია, კურსის დაფიქსირება და ჰეჯირება.',
  metadataBase: new URL('https://derivative.ge'),
  openGraph: {
    type: 'website',
    url: 'https://derivative.ge/',
    siteName: 'Derivative.ge',
    title: 'Derivative.ge — ხაზინა, რისკები, დერივატივები',
    description: 'სავალუტო ჰეჯირება იურიდიული პირებისთვის.',
  },
};

export const viewport: Viewport = {
  themeColor: '#0C0E14',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ka" className={`${display.variable} ${serifKa.variable} ${body.variable} ${sansKa.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
