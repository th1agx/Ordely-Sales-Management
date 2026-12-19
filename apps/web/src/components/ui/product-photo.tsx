import type { ProductPreviewDto } from '@ordely/contracts';

export const photoUrl = (productId: string, version: string) =>
  `/api/v1/products/${productId}/photo?v=${version}`;

const SIZES = {
  sm: 'h-9 w-9 rounded-md text-[13px]',
  md: 'h-11 w-11 rounded-lg text-[15px]',
  lg: 'h-16 w-16 rounded-lg text-[20px]',
  xl: 'h-28 w-28 rounded-xl text-[32px]',
  /** Ocupa a largura do cartão. */
  cover: 'aspect-[16/10] w-full rounded-md text-[44px]',
} as const;

type Size = keyof typeof SIZES;

/**
 * A foto do produto; sem foto, a primeira letra do nome. A imagem vem de uma rota com sessão,
 * por isso não passa pelo otimizador do Next.
 */
export function ProductPhoto({
  product,
  size = 'md',
  className = '',
}: {
  product: ProductPreviewDto;
  size?: Size;
  className?: string;
}) {
  const box = `${size === 'cover' ? '' : 'avatar'} ${SIZES[size]} shrink-0 overflow-hidden ${className}`;
  if (product.photoVersion) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl(product.productId, product.photoVersion)}
        alt=""
        loading="lazy"
        className={`${box} bg-white object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`${box} font-display flex items-center justify-center bg-surface-subtle font-bold text-text-muted`}
    >
      {product.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/**
 * As fotos dos primeiros itens, uma sobre a outra. Só empilha quem tem foto: iniciais
 * sobrepostas ficariam cortadas, então sem foto nenhuma aparece a do primeiro item.
 */
export function PhotoStack({
  products,
  size = 'md',
  max = 3,
}: {
  products: ProductPreviewDto[];
  size?: Size;
  max?: number;
}) {
  const pictured = products.filter((product) => product.photoVersion);
  const shown = pictured.length > 0 ? pictured.slice(0, max) : products.slice(0, 1);
  return (
    <span aria-hidden className="flex shrink-0">
      {shown.map((product, index) => (
        <ProductPhoto
          key={`${product.productId}-${index}`}
          product={product}
          size={size}
          className={`${shown.length > 1 ? 'ring-2 ring-canvas' : ''} ${index > 0 ? (size === 'sm' ? '-ml-3' : '-ml-6') : ''}`}
        />
      ))}
    </span>
  );
}
