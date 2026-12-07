import type {MetadataRoute} from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'Torre de Control', short_name: 'Torre', description: 'Tus tareas del turno, a un toque.', lang: 'es',
    start_url: '/', scope: '/', display: 'standalone', background_color: '#edf1f5', theme_color: '#10233b',
    icons: [
      {src: '/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
      {src: '/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
    ],
  };
}
