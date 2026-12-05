import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';
import { type Back, BackButton } from '@/components/ui/back-button';
import { messages } from '@/messages/pt-BR';
import { AuthDrone, AuthIllustration } from './auth-illustration';
import { LoginWorkshop, WorkshopBackdrop } from './login-workshop';
import styles from './login-workshop.module.css';

/** Contorno ondulado da borda direita da arte, esticado na altura da tela. */
const EDGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 1000" preserveAspectRatio="none"><path d="M0 0 H72 C40 90 96 150 74 240 C56 310 28 340 52 420 C78 500 98 530 70 610 C46 680 30 730 58 810 C80 870 92 930 66 1000 H0 Z"/></svg>`;

const WAVY_EDGE = {
  maskImage: `url("data:image/svg+xml,${encodeURIComponent(EDGE_SVG)}"), linear-gradient(#000, #000)`,
  maskSize: '110px 100%, calc(100% - 108px) 100%',
  maskPosition: 'right top, left top',
  maskRepeat: 'no-repeat',
} as const;

/**
 * Telas fora da �rea autenticada, sempre no tema escuro. No desktop largo, a ilustra��o ocupa
 * metade da tela de ponta a ponta, com a borda ondulada; em telas menores resta o formul�rio
 * com a marca no topo. O drone da arte atravessa a borda at� o lado do formul�rio.
 */
export function AuthShell({
  title,
  back,
  description,
  children,
  workshop = false,
  inert = false,
}: {
  title: string;
  back?: Back | undefined;
  description?: ReactNode;
  children: ReactNode;
  workshop?: boolean;
  inert?: boolean;
}) {
  return (
    <div
      className={`ink-surface flex min-h-dvh flex-col lg:flex-row ${workshop ? styles.shell : ''}`}
      inert={inert}
    >
      {workshop ? (
        <>
          <WorkshopBackdrop />
          <LoginWorkshop />
        </>
      ) : (
        <div className="sticky top-0 z-10 hidden h-dvh flex-1 lg:block">
          {/* Borda recortada em duas camadas, a rosa aparecendo por tr�s da arte. */}
          <div
            aria-hidden
            className="absolute inset-0 translate-x-[14px] bg-[#ff5fa8]"
            style={WAVY_EDGE}
          />
          <div className="absolute inset-0 overflow-hidden bg-[#140838]" style={WAVY_EDGE}>
            <AuthIllustration
              label={`Ordely. ${messages.tagline} A venda fechada no celular vira pedido, a m�quina monta a lista de compras, as caixas saem para entrega e o dinheiro chega ao banco.`}
            />
          </div>
          <AuthDrone className="pointer-events-none absolute top-[44%] -right-[110px] hidden w-[230px] xl:block" />
        </div>
      )}
      <main
        id="conteudo"
        className="relative flex flex-1 flex-col px-6 py-6 lg:min-w-[440px] lg:px-10 lg:py-8"
      >
        <Brand />
        <div className={`mx-auto flex w-full flex-1 flex-col justify-center py-10 ${
          workshop ? 'max-w-[500px]' : 'max-w-[380px]'
        }`}>
          {back ? (
            <div className="mb-4">
              <BackButton {...back} />
            </div>
          ) : null}
          <h1 className={`text-center font-bold tracking-tight ${
            workshop ? 'text-4xl leading-tight lg:text-5xl' : 'text-[32px] leading-10'
          }`}>{title}</h1>
          {description ? <p className="mt-2 text-center text-text-muted">{description}</p> : null}
          <div className="mt-8 flex flex-col gap-4">{children}</div>
          {/* Links p�blicos exigidos pelo Google para liberar a entrada com ele. */}
          <p className="mt-8 flex flex-wrap justify-center gap-x-4 text-[12px] text-text-muted">
            <Link href="/conheca" className="py-2 hover:text-text">
              Conhe�a a Ordely
            </Link>
            <Link href="/ajuda" className="py-2 hover:text-text">
              Ajuda
            </Link>
            <Link href="/privacidade" className="py-2 hover:text-text">
              Pol�tica de privacidade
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
