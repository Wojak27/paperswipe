// Polyfill Promise.withResolvers for browsers that don't support ES2024
// This wrapper exists because the PDF worker runs in a Web Worker context
// where the main-thread polyfill from lib/polyfills.ts does not apply.
if (typeof Promise.withResolvers === 'undefined') {
  Promise.withResolvers = function () {
    var resolve, reject;
    var promise = new Promise(function (res, rej) {
      resolve = res;
      reject = rej;
    });
    return { promise: promise, resolve: resolve, reject: reject };
  };
}

importScripts('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs');
