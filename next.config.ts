import path from 'node:path';
import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // Fija la raíz del proyecto: hay otros package-lock.json en carpetas superiores de este PC.
  outputFileTracingRoot: path.resolve(__dirname),
  devIndicators: false,
  // PGlite (Postgres en WASM, solo en local) no se empaqueta: se carga tal cual desde node_modules.
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'web-push'],
  eslint: {ignoreDuringBuilds: true},
  // Las fotos de evidencia llegan ya comprimidas desde el teléfono.
  experimental: {serverActions: {bodySizeLimit: '6mb'}},
  poweredByHeader: false,
  // El manifiesto va siempre en el <head>; si Next lo manda al <body>, la app no se puede instalar.
  htmlLimitedBots: /.*/,
  // Direcciones de antes, por si alguien las tiene guardadas.
  async redirects() {
    return [
      {source: '/panel/calendario', destination: '/panel', permanent: false},
      {source: '/panel/nuevo', destination: '/panel/cotizar', permanent: false},
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {key: 'X-Content-Type-Options', value: 'nosniff'},
          {key: 'Referrer-Policy', value: 'same-origin'},
          {key: 'Permissions-Policy', value: 'microphone=(), geolocation=()'},
        ],
      },
    ];
  },
};

export default nextConfig;
