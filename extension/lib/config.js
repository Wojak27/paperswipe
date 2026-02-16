// Extension configuration
// Set DEV_MODE to true when developing locally

const DEV_MODE = false; // Set to false for production

export const CONFIG = {
  // The main app URL
  APP_URL: DEV_MODE ? 'http://localhost:3000' : 'https://paperswipe.co',

  // API endpoints (relative to APP_URL)
  API: {
    AUTH_STATUS: '/api/auth/status',
    INTERACTIONS: '/api/interactions',
    PROJECTS: '/api/projects',
    QUOTA: '/api/quota',
  },

  // Supabase config (must match main app)
  SUPABASE_URL: 'https://nsxfpxsdqvkiwjlxosti.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5zeGZweHNkcXZraXdqbHhvc3RpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIxMTc5MTksImV4cCI6MjA3NzY5MzkxOX0.S0cZHEZ-R4CNuje8gEFsywsRTZfklAC42HCafjKs210',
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
