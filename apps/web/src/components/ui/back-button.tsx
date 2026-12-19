import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export type Back =
  /** Rótulo do destino, lido como "Voltar para …". */
  { label: string } & ({ href: string } | { onClick: () => void });

/** "o pedido #1" vira "Pedido #1": o nome do destino, como aparece na tela. */
function shown(label: string) {
  const name = label.replace(/^(o|a|os|as) /, '');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * O único botão de voltar do sistema (DESIGN §7), em cápsula como os outros botões. `iconOnly` é o
 * do cabeçalho das telas: a seta num círculo, ao lado do título; o destino aparece ao apontar.
 */
export function BackButton({ iconOnly = false, ...back }: Back & { iconOnly?: boolean }) {
  const name = `Voltar para ${back.label}`;
  const className = iconOnly
    ? 'inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border rim bg-surface text-text transition-colors hover:border-border-strong hover:bg-surface-subtle'
    : 'inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-border rim bg-surface pr-3.5 pl-2.5 text-[13px] font-medium text-text hover:border-border-strong hover:bg-surface-subtle';
  const content = iconOnly ? (
    <ArrowLeft size={18} aria-hidden />
  ) : (
    <>
      <ArrowLeft size={15} strokeWidth={2.25} aria-hidden className="shrink-0 text-text-muted" />
      <span className="truncate">{shown(back.label)}</span>
    </>
  );
  return 'href' in back ? (
    <Link href={back.href} aria-label={name} title={name} className={className}>
      {content}
    </Link>
  ) : (
    <button
      type="button"
      onClick={back.onClick}
      aria-label={name}
      title={name}
      className={className}
    >
      {content}
    </button>
  );
}
