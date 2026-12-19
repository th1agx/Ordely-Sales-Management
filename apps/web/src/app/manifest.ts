import type { MetadataRoute } from 'next';
import { messages } from '@/messages/pt-BR';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Ordely',
    short_name: 'Ordely',
    description: messages.tagline,
    start_url: '/',
    display: 'standalone',
    background_color: '#0f0f11',
    theme_color: '#0f0f11',
    lang: 'pt-BR',
    icons: [192, 512].map((size) => ({
      src: `/icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: 'image/png',
    })),
  };
}
