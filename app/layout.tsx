import type { Metadata } from 'next';
import ButtonEffects from '@/components/ButtonEffects';
import RevealEffects from '@/components/RevealEffects';
import './globals.css';

export const metadata: Metadata = {
  title: 'Free AI Cost Check: where your AI app wastes money | Encircle Technologies',
  description:
    'Upload your AI usage file and see, in plain words, where your AI app wastes money and how to cut the cost. Free, and your file never leaves your browser.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        {children}
        <ButtonEffects />
        <RevealEffects />
      </body>
    </html>
  );
}
