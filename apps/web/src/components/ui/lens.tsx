'use client';

import { useId, useLayoutEffect, useRef } from 'react';
import { LENS_SCALE, lensMap } from '@/lib/lens';

/** Só os navegadores com motor Chromium aplicam um filtro SVG ao que está atrás do elemento. */
const refracts = () => /Chrom(e|ium)\//.test(navigator.userAgent);

/**
 * O vidro das peças que flutuam (DESIGN §1): mostra o que passa por trás, curvado na borda como
 * numa lente. Vai dentro de um elemento `float`. Nos outros navegadores, só desfoca.
 */
export function Lens() {
  const id = `lens-${useId().replace(/\W/g, '')}`;
  const ref = useRef<HTMLSpanElement>(null);
  const filter = useRef<SVGFilterElement>(null);
  const image = useRef<SVGFEImageElement>(null);

  useLayoutEffect(() => {
    const glass = ref.current;
    if (!glass || !refracts()) return;
    const draw = () => {
      const width = Math.round(glass.offsetWidth);
      const height = Math.round(glass.offsetHeight);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!width || !height || !context) return;
      canvas.width = width;
      canvas.height = height;
      const radius = parseFloat(getComputedStyle(glass).borderTopLeftRadius) || 0;
      const map = lensMap(width, height, radius, Math.min(18, height / 2));
      context.putImageData(new ImageData(map, width, height), 0, 0);
      for (const node of [filter.current, image.current]) {
        node?.setAttribute('width', String(width));
        node?.setAttribute('height', String(height));
      }
      image.current?.setAttribute('href', canvas.toDataURL());
      glass.style.backdropFilter = `blur(3px) url(#${id}) saturate(1.6) brightness(var(--lens-light))`;
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(glass);
    return () => observer.disconnect();
  }, [id]);

  return (
    <span ref={ref} aria-hidden className="lens">
      <svg width="0" height="0" className="absolute">
        <filter
          ref={filter}
          id={id}
          x="0"
          y="0"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage ref={image} x="0" y="0" result="map" preserveAspectRatio="none" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            scale={LENS_SCALE}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
    </span>
  );
}
