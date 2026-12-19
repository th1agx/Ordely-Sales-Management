'use client';

import Link from 'next/link';
import { type ReactNode, useRef } from 'react';
import { Brand } from '@/components/brand';
import styles from './login-workshop.module.css';
import { useSheetSwap } from './use-sheet-swap';

const ENTRANCE = 'Entrar';

type AuthShellProps = {
  title: string;
  back?: { href: string; label: string } | undefined;
  description?: ReactNode;
  children: ReactNode;
  inert?: boolean;
};

/**
 * Telas fora da área autenticada, sempre no tema escuro. O gato fica no layout. No computador o
 * formulário fica à direita dele, direto sobre o fundo; no celular, numa folha de vidro logo abaixo.
 * Cada título é uma tela: mudar de título anima a troca.
 */
export function AuthShell(props: AuthShellProps) {
  return <Sheet key={props.title} {...props} />;
}

function Sheet({ title, back, description, children, inert = false }: AuthShellProps) {
  const sheet = useRef<HTMLElement>(null);
  useSheetSwap(sheet, title === ENTRANCE);
  return (
    <main ref={sheet} id="conteudo" className={`glass ${styles.sheet}`} inert={inert}>
      <Brand />
      <div data-swap className={styles.content}>
        <h1 className="font-display text-[34px] font-medium leading-10 tracking-[-0.03em] text-balance lg:text-[44px] lg:leading-[1.08]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 text-[15px] text-text-muted text-pretty">{description}</p>
        ) : null}
        <div className="mt-8 flex flex-col gap-5">
          {children}
          {back ? (
            <Link
              href={back.href}
              className="self-center py-2 text-[14px] font-semibold text-accent-text hover:text-text"
            >
              Voltar para {back.label}
            </Link>
          ) : null}
        </div>
      </div>
      {/* Links públicos exigidos pelo Google para liberar a entrada com ele. */}
      <nav
        aria-label="Sobre a Ordely"
        className="flex flex-wrap gap-x-4 text-[12px] text-text-muted"
      >
        <Link href="/conheca" className="py-2 hover:text-text">
          Conheça a Ordely
        </Link>
        <Link href="/ajuda" className="py-2 hover:text-text">
          Ajuda
        </Link>
        <Link href="/privacidade" className="py-2 hover:text-text">
          Política de privacidade
        </Link>
        <Link href="/termos" className="py-2 hover:text-text">
          Termos de uso
        </Link>
      </nav>
    </main>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  return (
    <p role="alert" className="text-[13px] text-danger empty:hidden">
      {message}
    </p>
  );
}
