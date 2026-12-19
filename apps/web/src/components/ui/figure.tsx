import { splitCents } from '@/lib/count-up';
import { CountUp } from './count-up';

/** Um número em destaque, que conta até o valor; os centavos ficam mais apagados. */
export function Figure({ text }: { text: string }) {
  const [whole, cents] = splitCents(text);
  return (
    <>
      <CountUp text={whole} />
      {cents ? <span className="cents tabular-nums">{cents}</span> : null}
    </>
  );
}
