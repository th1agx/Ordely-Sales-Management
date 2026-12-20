import type { OrganizationDto } from '@ordely/contracts';
import { initialsOf } from '@/components/ui/initials';
import { logoUrl } from '@/features/session/store-logo';

/** O dobro do tamanho em que aparece, para ficar nítida na tela e no papel. */
const SIZE = 156;

async function loadLogo(version: string): Promise<ImageBitmap | null> {
  try {
    const response = await fetch(logoUrl(version));
    return response.ok ? await createImageBitmap(await response.blob()) : null;
  } catch {
    return null;
  }
}

/**
 * A marca da loja num PNG quadrado: a logo sobre branco ou, sem logo, as iniciais sobre o roxo.
 * Se o navegador não conseguir desenhar, a planilha sai sem ela.
 */
export async function storeBadge(
  store: Pick<OrganizationDto, 'name' | 'logoVersion'>,
): Promise<Uint8Array | null> {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const logo = store.logoVersion ? await loadLogo(store.logoVersion) : null;

  context.fillStyle = logo ? '#ffffff' : '#6a3fe0';
  context.beginPath();
  context.roundRect(0, 0, SIZE, SIZE, SIZE * 0.22);
  context.fill();
  if (logo) {
    const scale = (SIZE * 0.86) / Math.max(logo.width, logo.height);
    const [width, height] = [logo.width * scale, logo.height * scale];
    context.drawImage(logo, (SIZE - width) / 2, (SIZE - height) / 2, width, height);
  } else {
    context.fillStyle = '#ffffff';
    context.font = `600 ${SIZE * 0.42}px ${getComputedStyle(document.body).fontFamily}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(initialsOf(store.name), SIZE / 2, SIZE * 0.53);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}
