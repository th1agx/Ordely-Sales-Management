import { RequiredNote } from '@/components/ui/field';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';
import { LoginWorkshop, WorkshopBackdrop } from './login-workshop';
import styles from './login-workshop.module.css';

/**
 * Telas fora da área autenticada, sempre no tema escuro. No desktop largo, a oficina ocupa o
 * lado esquerdo; em telas menores resta o formulário com a marca no topo.
 */
export function AuthShell({
  title,
  back,
  description,
  children,
  inert = false,
}: {
  title: string;
  back?: { href: string; label: string } | undefined;
  description?: ReactNode;
  children: ReactNode;
  inert?: boolean;
}) {
  return (
    <div
      className={`ink-surface flex min-h-dvh flex-col lg:flex-row ${styles.shell}`}
      inert={inert}
    >
      <WorkshopBackdrop />
      <LoginWorkshop />
      <main
        id="conteudo"
        className="relative flex flex-1 flex-col px-6 py-6 lg:min-w-[440px] lg:px-10 lg:py-8"
      >
        <Brand />
        <div className="mx-auto flex w-full max-w-[500px] flex-1 flex-col justify-center py-10">
          <h1 className="text-center text-4xl font-bold leading-tight tracking-tight lg:text-5xl">
            {title}
          </h1>
          {description ? <p className="mt-2 text-center text-text-muted">{description}</p> : null}
          <div className="mt-8 flex flex-col gap-4">
            <RequiredNote />
            {children}
            {back ? (
              <Link
                href={back.href}
                className="self-center py-2 text-[13px] font-semibold text-accent-text"
              >
                Voltar para {back.label}
              </Link>
            ) : null}
          </div>
          {/* Links públicos exigidos pelo Google para liberar a entrada com ele. */}
          <p className="mt-8 flex flex-wrap justify-center gap-x-4 text-[12px] text-text-muted">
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
          </p>
        </div>
      </main>
    </div>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  return (
    <p role="alert" className="text-[13px] text-danger empty:hidden">
      {message}
    </p>
  );
}
