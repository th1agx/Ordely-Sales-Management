import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/** Conteúdo opcional recolhido. */
export function Disclosure({
  title,
  open,
  children,
}: {
  title: ReactNode;
  /** Chega aberto, quando já há o que mostrar. */
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="group" open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-[14px] font-semibold text-accent-text md:min-h-9 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          size={16}
          aria-hidden
          className="shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="pt-1">{children}</div>
    </details>
  );
}
