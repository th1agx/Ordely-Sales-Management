// Cores com contraste suficiente para a letra branca.
const COLORS = ['#6d4fd0', '#0a7268', '#8f5a17', '#2a63bd', '#b03a6f', '#545d6b'];

/** As iniciais de uma pessoa, sempre na mesma cor para o mesmo nome. */
export function Initials({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : '']
    .map((word) => word?.charAt(0) ?? '')
    .join('')
    .toUpperCase();
  const color =
    COLORS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length];
  return (
    <span
      aria-hidden
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white"
      style={{ backgroundColor: color }}
    >
      {letters}
    </span>
  );
}
