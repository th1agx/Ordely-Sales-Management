import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import { Instrument_Sans } from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import { messages } from '@/messages/pt-BR';
import { Providers } from './providers';
import './globals.css';

// Uma família para tudo: texto, títulos e números (DESIGN §3, 03/12/2026).
// O itálico serve ao título das telas, para não se confundir com os números (DESIGN §3).
const instrument = Instrument_Sans({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-instrument',
});

// Mudar a versão quando os ícones mudarem: o navegador guarda o favicon pelo endereço e não o
// busca de novo sozinho (o laranja antigo seguia aparecendo depois da troca para o violeta).
const ICON_VERSION = 2;

const productionDomain = process.env['VERCEL_PROJECT_PRODUCTION_URL'];
const appUrl =
  process.env['APP_URL'] ??
  (productionDomain ? `https://${productionDomain}` : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: { default: messages.brand, template: `%s · ${messages.brand}` },
  description: messages.tagline,
  icons: {
    icon: [16, 32, 48].map((size) => ({
      url: `/favicon-${size}.png?v=${ICON_VERSION}`,
      sizes: `${size}x${size}`,
      type: 'image/png',
    })),
    apple: [{ url: `/apple-touch-icon.png?v=${ICON_VERSION}`, sizes: '180x180' }],
  },
  openGraph: {
    title: messages.brand,
    description: messages.tagline,
    images: [{ url: '/ordely-open-graph.png', width: 1200, height: 630 }],
    locale: 'pt_BR',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#11151b' },
    { media: '(prefers-color-scheme: dark)', color: '#06080a' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Cada página é gerada na requisição, para levar o nonce da política de conteúdo (proxy.ts).
  await connection();
  // O tema escolhido já vem no HTML, sem piscar; sem escolha, o CSS segue o sistema.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="pt-BR" className={instrument.variable} data-theme={theme}>
      <body>
        <a href="#conteudo" className="skip-link">
          Ir para o conteúdo
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
