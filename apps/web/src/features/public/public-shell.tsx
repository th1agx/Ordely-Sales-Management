import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';

/** Quem responde pela Ordely: aparece na apresentação, na ajuda, na política e nos termos. */
export const responsible = {
  name: 'Ordely',
  email: 'ordelysales@gmail.com',
};

/**
 * A moldura das páginas abertas sem conta (apresentação, ajuda, privacidade e termos): a marca,
 * que leva à apresentação, "Ajuda" e "Entrar" no alto; os documentos e o contato embaixo.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <header className="px-4 py-4">
        <div className="mx-auto flex max-w-[720px] items-center justify-between gap-4">
          <Link href="/conheca" aria-label="Ordely, conhecer">
            <Brand />
          </Link>
          <nav aria-label="Ordely" className="flex gap-5 text-[13px] font-medium">
            <Link href="/ajuda" className="py-2 text-text-muted hover:text-text">
              Ajuda
            </Link>
            <Link href="/entrar" className="py-2 text-text hover:text-accent-text">
              Entrar
            </Link>
          </nav>
        </div>
      </header>
      <main id="conteudo" className="mx-auto w-full max-w-[720px] flex-1 px-4 py-10">
        {children}
      </main>
      <footer className="border-t border-border px-4 py-6">
        <div className="mx-auto flex max-w-[720px] flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-text-muted">
          <Link href="/ajuda" className="py-2 hover:text-text">
            Ajuda
          </Link>
          <Link href="/privacidade" className="py-2 hover:text-text">
            Política de privacidade
          </Link>
          <Link href="/termos" className="py-2 hover:text-text">
            Termos de uso
          </Link>
          <span className="py-2 sm:ml-auto">{responsible.email}</span>
        </div>
      </footer>
    </div>
  );
}

export function ContactEmail() {
  return (
    <a href={`mailto:${responsible.email}`} className="font-medium text-accent-text underline">
      {responsible.email}
    </a>
  );
}
