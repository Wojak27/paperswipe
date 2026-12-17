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
    // PDF.js ships a minified ES module. Keep Next 14's script minifier
    // from parsing the worker again as a classic script.
    if (!isServer) {
      config.plugins.push({
        apply(compiler) {
          compiler.hooks.compilation.tap('PdfWorkerAsset', compilation => {
            compilation.hooks.processAssets.tap({ name: 'PdfWorkerAsset', stage: -100 }, assets => {
              for (const name of Object.keys(assets)) {
                if (name.startsWith('static/media/pdf.worker.min.')) {
                  compilation.updateAsset(name, assets[name], { minimized: true });
                }
              }
            });
          });
        },
      });
    }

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
