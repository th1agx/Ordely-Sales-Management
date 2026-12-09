import {
  Check,
  Globe,
  ImageIcon,
  KeyRound,
  type LucideIcon,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Store,
  Trash2,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { SectionSkeleton } from '@/components/ui/loading';

/** O desenho de cada assunto; o que não está aqui usa o de ajustes. */
const ICONS: Record<string, LucideIcon> = {
  Organização: Store,
  'Logo da loja': ImageIcon,
  'Recebimento por link': Wallet,
  'E-mail que envia': Mail,
  'Pedidos do site': Globe,
  Pessoas: Users,
  Desativadas: Users,
  'Convites pendentes': Mail,
  'O que cada perfil faz': ShieldCheck,
  'Seus dados': User,
  Senha: KeyRound,
  'Verificação em duas etapas': ShieldCheck,
  'Aparelhos conectados': Smartphone,
  'Excluir conta': Trash2,
};

/**
 * Seção das Configurações: um bloco por assunto, com o desenho dele, o que ele muda e os campos.
 */
export function Section({
  title,
  count,
  description,
  children,
}: {
  title: string;
  count?: number;
  description?: ReactNode;
  children: ReactNode;
}) {
  const Icon = ICONS[title] ?? SlidersHorizontal;
  return (
    <section
      aria-label={title}
      className="mb-3 grid min-w-0 gap-x-4 rounded-lg border border-border bg-surface p-4 md:grid-cols-[44px_minmax(0,1fr)] md:p-5"
    >
      <span
        aria-hidden
        className="hidden h-11 w-11 items-center justify-center rounded-md bg-accent-subtle text-accent-text md:flex"
      >
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <header className="mb-4">
          <h2 className="text-[16px] font-semibold">
            {title}
            {count === undefined ? null : (
              <span className="ml-2 font-mono text-[13px] font-normal text-text-muted">
                {count}
              </span>
            )}
          </h2>
          {description ? (
            <p className="text-[13px] leading-5 text-text-muted">{description}</p>
          ) : null}
        </header>
        {children}
      </div>
    </section>
  );
}

/**
 * O botão de salvar e o que ele tem a dizer: com mudanças, vira a ação principal e avisa que há
 * algo por salvar; depois de salvar, confirma no próprio lugar.
 */
export function SaveRow({
  label,
  dirty,
  pending,
  saved,
}: {
  label: string;
  dirty: boolean;
  pending: boolean;
  saved: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant={dirty ? 'primary' : 'secondary'} disabled={pending || !dirty}>
        {pending ? 'Salvando…' : label}
      </Button>
      <span role="status" className="text-[13px]">
        {dirty ? (
          <span className="rise inline-block text-text-muted">Há alterações por salvar</span>
        ) : saved ? (
          <span className="rise inline-flex items-center gap-1.5 font-medium text-success">
            <Check size={15} strokeWidth={3} aria-hidden />
            Salvo
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** Estados de carregamento e erro de uma lista. */
export function QueryState({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  return error ? (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3">
      <p role="alert" className="text-danger">
        {error.message}
      </p>
      <Button onClick={onRetry}>Tentar novamente</Button>
    </div>
  ) : (
    <SectionSkeleton />
  );
}
