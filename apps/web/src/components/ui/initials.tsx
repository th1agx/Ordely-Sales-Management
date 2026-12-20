// Tons de roxo com contraste suficiente para a letra branca.
const COLORS = ['#6a3fe0', '#5531b8', '#7a52d6', '#4a2a9c', '#8450d6', '#5d4a86'];

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words[words.length - 1] : '']
    .map((word) => word?.charAt(0) ?? '')
    .join('')
    .toUpperCase();
}

/** As iniciais de uma pessoa, sempre na mesma cor para o mesmo nome. */
export function Initials({ name }: { name: string }) {
  const color =
    COLORS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length];
  return (
    <span
      aria-hidden
      className="avatar inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white"
      style={{ backgroundColor: color }}
    >
      {initialsOf(name)}
    </span>
  );
}
