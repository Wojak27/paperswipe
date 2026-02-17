// Extension configuration
// Set DEV_MODE to true when developing locally

const DEV_MODE = false; // Set to false for production

export const CONFIG = {
  // The main app URL
  APP_URL: DEV_MODE ? 'http://localhost:3000' : 'https://paperswipe.co',

  // API endpoints (relative to APP_URL)
  API: {
    AUTH_STATUS: '/api/auth/status',
    AUTH_REFRESH: '/api/auth/refresh',
    AUTH_VERIFY: '/api/auth/verify',
    INTERACTIONS: '/api/interactions',
    PROJECTS: '/api/projects',
    QUOTA: '/api/quota',
  },
};

/**
 * Get full API URL
 * @param {string} endpoint - API endpoint key or path
 * @returns {string} Full URL
 */
export function getApiUrl(endpoint) {
  const path = CONFIG.API[endpoint] || endpoint;
  return `${CONFIG.APP_URL}${path}`;
}
