import type {MetadataRoute} from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'Torre de Control', short_name: 'Torre', description: 'Tu operación, con alguien siempre pendiente.', lang: 'es',
    start_url: '/', scope: '/', display: 'standalone', background_color: '#fafafa', theme_color: '#fafafa',
    icons: [
      {src: '/icono-192-v2.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icono-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
      {src: '/icono-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
    ],
  };
}
