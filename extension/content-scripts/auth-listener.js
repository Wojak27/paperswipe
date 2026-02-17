// Auth listener content script
// Runs on the main app's extension-auth page to capture auth tokens

(function() {
  'use strict';

  // Listen for auth messages from the extension-auth page
  window.addEventListener('message', (event) => {
    // Only accept messages from the same origin
    if (event.source !== window) return;

    if (event.data?.type === 'PAPERSWIPE_AUTH') {
      const { accessToken, refreshToken, expiresAt } = event.data;

      if (accessToken && refreshToken) {
        // Send tokens to the service worker
        chrome.runtime.sendMessage({
          action: 'setAuth',
          accessToken,
          refreshToken,
          expiresAt: expiresAt || null,
        }).then(() => {
          console.log('Auth tokens saved to extension');
        }).catch((error) => {
          console.error('Failed to save auth tokens:', error);
        });
      }
    }
  });

  // Also check localStorage for auth tokens (backup method)
  function checkLocalStorage() {
    try {
      const authData = localStorage.getItem('paperswipe_extension_auth');
      if (authData) {
        const { accessToken, refreshToken, expiresAt, timestamp } = JSON.parse(authData);

        // Only use if recent (within last 30 seconds)
        if (Date.now() - timestamp < 30000) {
          chrome.runtime.sendMessage({
            action: 'setAuth',
            accessToken,
            refreshToken,
            expiresAt: expiresAt || null,
          }).then(() => {
            console.log('Auth tokens saved from localStorage');
            // Clean up
            localStorage.removeItem('paperswipe_extension_auth');
          }).catch((error) => {
            console.error('Failed to save auth tokens:', error);
          });
        }
      }
    } catch (error) {
      // Ignore localStorage errors
    }
  }

  // Check on load
  checkLocalStorage();

  // Also observe for changes
  const observer = new MutationObserver(() => {
    checkLocalStorage();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  // Clean up after 1 minute
  setTimeout(() => {
    observer.disconnect();
  }, 60000);
})();
