import { type NextRequest, NextResponse } from 'next/server';

const development = process.env.NODE_ENV === 'development';

// Os erros da página vão ao Sentry só com o DSN, e só então a origem dele entra no connect-src
// (mesma regra de src/lib/error-reporting.ts).
const sentryOrigin = (() => {
  const dsn = process.env['NEXT_PUBLIC_SENTRY_DSN'];
  try {
    return dsn ? new URL(dsn).origin : null;
  } catch {
    return null;
  }
})();

/**
 * Política de conteúdo com um nonce novo a cada página: só roda o script que o próprio Next
 * marcou nesta resposta, e o que ele carregar ('strict-dynamic'). Um script injetado na página
 * não tem o nonce e não roda. Os estilos seguem com 'unsafe-inline', porque os atributos `style`
 * do React não aceitam nonce; estilo não executa código.
 */
export function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // O ViaCEP completa o endereço a partir do CEP, no cadastro do cliente.
    `connect-src 'self' https://viacep.com.br${sentryOrigin ? ` ${sentryOrigin}` : ''}${development ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = contentSecurityPolicy(nonce);
  // O Next lê o nonce deste cabeçalho da requisição e o põe nos scripts que gera.
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

export const config = {
  matcher: [
    {
      // Páginas, sem a API (que tem a própria política), os arquivos estáticos e as pré-cargas.
      source:
        '/((?!api|_next/static|_next/image|favicon|apple-touch-icon|.*\\.(?:png|svg|ico|webp|jpg|txt|xml)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
