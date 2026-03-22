/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    domains: ['arxiv.org'],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  async redirects() {
    return [
      { source: '/deck', destination: '/console/deck', permanent: true },
      { source: '/deck/:path*', destination: '/console/deck/:path*', permanent: true },
      { source: '/me/:path*', destination: '/console/:path*', permanent: true },
    ];
  },
  // Transpile react-pdf-highlighter-plus to fix EventBus import issues
  transpilePackages: ['react-pdf-highlighter-plus'],
  webpack: (config, { isServer }) => {
    // Exclude native modules from webpack bundling
    if (isServer) {
      config.externals.push({
        '@napi-rs/canvas': 'commonjs @napi-rs/canvas',
        'canvas': 'commonjs canvas',
      });
    }

    // Fix for canvas and pdfjs in client-side rendering
    config.resolve.alias = {
      ...config.resolve.alias,
      canvas: false,
      encoding: false,
    };

    return config;
  },
};

module.exports = nextConfig;
