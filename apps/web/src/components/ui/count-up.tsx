'use client';

import { useLayoutEffect, useRef } from 'react';
import { readNumber, writeNumber } from '@/lib/count-up';

const DURATION = 600;

/**
 * Um número que conta até o valor na abertura do app e quando muda; na troca de tela já nasce pronto. Mexe só no texto já desenhado, e
 * termina sempre no texto exato que recebeu.
 */
export function CountUp({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  useLayoutEffect(() => {
    const node = ref.current?.firstChild;
    const target = readNumber(text);
    if (!node) return;
    // Uma contagem interrompida deixa um número do meio do caminho: o texto novo vale sempre.
    node.nodeValue = text;
    if (!target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const opening = document.documentElement.dataset['navigated'] === undefined;
    const from = shown.current ?? (opening ? 0 : target.value);
    shown.current = target.value;
    if (from === target.value) return;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / DURATION));
      shown.current = from + (target.value - from) * (1 - (1 - progress) ** 4);
      node.nodeValue = progress === 1 ? text : writeNumber(text, shown.current, target.decimals);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    tick(started);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return (
    <span ref={ref} className="tabular-nums">
      {text}
    </span>
  );
}
