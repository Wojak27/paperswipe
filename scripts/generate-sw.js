#!/usr/bin/env node
/**
 * Generates service worker with automatic cache versioning
 * Uses git commit SHA or timestamp as cache version
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Get version from git commit SHA or use timestamp as fallback
let version;
try {
  version = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
} catch {
  version = Date.now().toString(36);
}

const swContent = `// Auto-generated service worker - do not edit directly
// Generated at: ${new Date().toISOString()}
// Version: ${version}

const CACHE_NAME = 'arxiv-swipe-${version}';
const urlsToCache = [
  '/',
  '/try',
  '/manifest.json',
];

self.addEventListener('install', (event) => {
  // Skip waiting to activate new service worker immediately
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(urlsToCache);
    })
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      // Return cached version or fetch new
      return response || fetch(event.request);
    })
  );
});

self.addEventListener('activate', (event) => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (!cacheWhitelist.includes(cacheName)) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      // Take control of all clients immediately
      return self.clients.claim();
    })
  );
});
`;

const outputPath = path.join(__dirname, '..', 'public', 'sw.js');
fs.writeFileSync(outputPath, swContent);
console.log(`✓ Generated sw.js with cache version: ${version}`);
