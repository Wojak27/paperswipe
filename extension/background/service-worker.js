// Background service worker for handling auth and API communication

import { CONFIG, getApiUrl } from '../lib/config.js';
import { lookupPaper as lookupPaperOA, getShortId as getShortIdFromOA } from '../lib/openalex.js';

// Storage keys
const STORAGE_KEYS = {
  ACCESS_TOKEN: 'accessToken',
  REFRESH_TOKEN: 'refreshToken',
  EXPIRES_AT: 'expiresAt',
  USER: 'user',
};

/**
 * Get stored auth tokens
 */
async function getAuthTokens() {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.ACCESS_TOKEN,
    STORAGE_KEYS.REFRESH_TOKEN,
    STORAGE_KEYS.EXPIRES_AT,
  ]);
  return {
    accessToken: result[STORAGE_KEYS.ACCESS_TOKEN],
    refreshToken: result[STORAGE_KEYS.REFRESH_TOKEN],
    expiresAt: result[STORAGE_KEYS.EXPIRES_AT] || 0,
  };
}

/**
 * Store auth tokens
 */
async function setAuthTokens(accessToken, refreshToken, expiresAt) {
  const data = {
    [STORAGE_KEYS.ACCESS_TOKEN]: accessToken,
    [STORAGE_KEYS.REFRESH_TOKEN]: refreshToken,
  };
  if (expiresAt) {
    data[STORAGE_KEYS.EXPIRES_AT] = expiresAt;
  }
  await chrome.storage.local.set(data);
}

/**
 * Clear auth data
 */
async function clearAuth() {
  await chrome.storage.local.remove([
    STORAGE_KEYS.ACCESS_TOKEN,
    STORAGE_KEYS.REFRESH_TOKEN,
    STORAGE_KEYS.EXPIRES_AT,
    STORAGE_KEYS.USER,
  ]);
  chrome.alarms.clear('token-refresh');
}

/**
 * Make authenticated API request.
 * Proactively refreshes token if near-expiry, and opens re-auth page on failure.
 */
async function apiRequest(endpoint, options = {}) {
  const { accessToken, expiresAt } = await getAuthTokens();

  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  // Proactively refresh if token is expired or near-expiry (< 60s)
  const now = Math.floor(Date.now() / 1000);
  let currentToken = accessToken;
  if (expiresAt > 0 && now >= expiresAt - 60) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      const updated = await getAuthTokens();
      currentToken = updated.accessToken;
    }
  }

  const url = getApiUrl(endpoint);
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${currentToken}`,
      ...options.headers,
    },
  });

  if (response.status === 401) {
    // Token rejected by server, try to refresh
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      const { accessToken: newToken } = await getAuthTokens();
      return fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${newToken}`,
          ...options.headers,
        },
      });
    }
    // Refresh failed — trigger re-auth
    triggerReAuth();
    throw new Error('Authentication expired');
  }

  return response;
}

/**
 * Open the extension-auth page so the user can re-authenticate.
 * Debounced to avoid opening multiple tabs.
 */
let reAuthPending = false;
function triggerReAuth() {
  if (reAuthPending) return;
  reAuthPending = true;
  chrome.tabs.create({ url: `${CONFIG.APP_URL}/extension-auth` });
  setTimeout(() => { reAuthPending = false; }, 30000);
}

/**
 * Refresh access token via the app's /api/auth/refresh endpoint.
 * This avoids calling supabase.co directly (which may be blocked by firewalls).
 * Uses a mutex to prevent concurrent refreshes (Supabase rolling tokens are single-use).
 */
let refreshPromise = null;
async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = _doRefreshAccessToken();
  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

async function _doRefreshAccessToken() {
  const { refreshToken } = await getAuthTokens();
  if (!refreshToken) {
    return false;
  }

  try {
    const url = getApiUrl('/api/auth/refresh');
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
      console.warn('Token refresh returned:', response.status);
      return false;
    }

    const data = await response.json();
    await setAuthTokens(data.access_token, data.refresh_token, data.expires_at);

    // Update cached user if provided
    if (data.user) {
      await chrome.storage.local.set({ [STORAGE_KEYS.USER]: data.user });
    }

    // Schedule proactive refresh
    if (data.expires_in) {
      scheduleTokenRefresh(data.expires_in);
    }

    return true;
  } catch (error) {
    console.error('Token refresh failed:', error);
    return false;
  }
}

/**
 * Schedule a proactive token refresh before expiry.
 * Uses chrome.alarms which persist across service worker restarts.
 * @param {number} expiresIn - Seconds until token expires
 */
function scheduleTokenRefresh(expiresIn) {
  // Refresh 5 minutes before expiry, but at least 30 seconds from now
  const refreshInMinutes = Math.max(0.5, (expiresIn - 300) / 60);
  chrome.alarms.create('token-refresh', {
    delayInMinutes: refreshInMinutes,
  });
}

// Listen for alarm events (proactive token refresh)
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'token-refresh') {
    console.log('[Paperswipe] Proactive token refresh triggered');
    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      console.warn('[Paperswipe] Proactive token refresh failed, will retry on next API call');
    }
  }
});

/**
 * Check if user is authenticated.
 * Optimistic: if tokens exist and haven't expired, return cached user immediately.
 * If token is expired or near-expiry, try to refresh via the app API.
 * Never clears auth — only explicit logout clears tokens.
 */
async function checkAuth() {
  const { accessToken, refreshToken, expiresAt } = await getAuthTokens();
  if (!accessToken) {
    return { authenticated: false, user: null };
  }

  // Get cached user
  const cached = await chrome.storage.local.get(STORAGE_KEYS.USER);
  const cachedUser = cached[STORAGE_KEYS.USER] || null;

  const now = Math.floor(Date.now() / 1000);
  const tokenExpired = expiresAt > 0 && now >= expiresAt;
  const tokenNearExpiry = expiresAt > 0 && (expiresAt - now) < 300;

  // Fast path: token is not expired and we have a cached user
  if (!tokenExpired && cachedUser && expiresAt > 0) {
    // If near expiry, trigger background refresh (don't await)
    if (tokenNearExpiry) {
      refreshAccessToken().catch(err => console.warn('Background refresh failed:', err));
    }
    return { authenticated: true, user: cachedUser };
  }

  // Token is expired or we have no expiry info — try to verify via app API
  if (!tokenExpired) {
    try {
      const url = getApiUrl('/api/auth/verify');
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (data.valid && data.user) {
          await chrome.storage.local.set({ [STORAGE_KEYS.USER]: data.user });
          return { authenticated: true, user: data.user };
        }
      }
    } catch (error) {
      console.warn('Auth verify failed:', error);
    }
  }

  // Token expired or verify failed — try to refresh
  if (refreshToken) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      const updatedCached = await chrome.storage.local.get(STORAGE_KEYS.USER);
      return {
        authenticated: true,
        user: updatedCached[STORAGE_KEYS.USER] || cachedUser,
      };
    }
  }

  // All else failed but we still have tokens — trust cached user
  if (cachedUser) {
    return { authenticated: true, user: cachedUser };
  }

  return { authenticated: false, user: null };
}

/**
 * Create or get offscreen document for PDF processing
 */
let creatingOffscreen = null;
async function setupOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL('offscreen/offscreen.html');

  // Check if we already have an offscreen document
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [offscreenUrl],
  });

  if (existingContexts.length > 0) {
    return;
  }

  // Create the offscreen document
  if (creatingOffscreen) {
    await creatingOffscreen;
  } else {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: offscreenUrl,
      reasons: ['DOM_PARSER'],
      justification: 'Parse and compress PDF files for upload',
    });
    await creatingOffscreen;
    creatingOffscreen = null;
  }
}

/**
 * Send message to offscreen document
 */
async function sendToOffscreen(message) {
  await setupOffscreenDocument();
  return chrome.runtime.sendMessage({ target: 'offscreen', ...message });
}

/**
 * Upload a PDF file via multipart form data
 */
async function uploadPdfToServer(workId, pdfData) {
  const { accessToken } = await getAuthTokens();

  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');
  const url = getApiUrl(`/api/works/${shortId}/upload`);

  // Convert base64 back to blob
  const binaryString = atob(pdfData.base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });

  const formData = new FormData();
  formData.append('file', blob, 'paper.pdf');
  formData.append('hash', pdfData.hash);
  formData.append('originalSize', pdfData.originalSize.toString());

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: formData,
  });

  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      const { accessToken: newToken } = await getAuthTokens();
      return fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${newToken}`,
        },
        body: formData,
      });
    }
    triggerReAuth();
    throw new Error('Authentication expired');
  }

  return response;
}

// Handle messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Ignore messages meant for offscreen document
  if (request.target === 'offscreen') {
    return false;
  }

  handleMessage(request).then(sendResponse).catch((error) => {
    sendResponse({ error: error.message });
  });
  return true; // Keep message channel open for async response
});

async function handleMessage(request) {
  switch (request.action) {
    case 'checkAuth':
      return checkAuth();

    case 'setAuth':
      await setAuthTokens(request.accessToken, request.refreshToken, request.expiresAt);
      // Schedule proactive refresh if we have expiry info
      if (request.expiresAt) {
        const expiresIn = request.expiresAt - Math.floor(Date.now() / 1000);
        if (expiresIn > 0) {
          scheduleTokenRefresh(expiresIn);
        }
      }
      return { success: true };

    case 'logout':
      await clearAuth();
      return { success: true };

    case 'getProjects':
      const projectsResponse = await apiRequest('/api/projects');
      if (!projectsResponse.ok) {
        throw new Error('Failed to fetch projects');
      }
      return projectsResponse.json();

    case 'getQuota':
      const quotaResponse = await apiRequest('/api/quota');
      if (!quotaResponse.ok) {
        throw new Error('Failed to fetch quota');
      }
      return quotaResponse.json();

    case 'getInteractionStatus':
      const statusResponse = await apiRequest(`/api/interactions/${request.paperId}`);
      if (statusResponse.status === 404) {
        return { action: null };
      }
      if (!statusResponse.ok) {
        throw new Error('Failed to fetch interaction status');
      }
      return statusResponse.json();

    case 'saveInteraction':
      const saveResponse = await apiRequest('/api/interactions', {
        method: 'POST',
        body: JSON.stringify({
          paperId: request.paperId,
          action: request.interactionAction,
          paper: request.paper,
        }),
      });
      if (!saveResponse.ok) {
        const error = await saveResponse.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to save interaction');
      }
      return saveResponse.json();

    case 'removeInteraction':
      const removeResponse = await apiRequest(`/api/interactions/${request.paperId}`, {
        method: 'DELETE',
      });
      if (!removeResponse.ok) {
        throw new Error('Failed to remove interaction');
      }
      return removeResponse.json();

    case 'addToProject':
      const addResponse = await apiRequest(`/api/projects/${request.projectId}/papers`, {
        method: 'POST',
        body: JSON.stringify({
          paperId: request.paperId,
          paper: request.paper,
        }),
      });
      if (!addResponse.ok) {
        const error = await addResponse.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to add to project');
      }
      return addResponse.json();

    case 'removeFromProject':
      const removeFromProjectResponse = await apiRequest(
        `/api/projects/${request.projectId}/papers/${request.paperId}`,
        { method: 'DELETE' }
      );
      if (!removeFromProjectResponse.ok) {
        throw new Error('Failed to remove from project');
      }
      return removeFromProjectResponse.json();

    case 'getPaperProjectStatus':
      const paperStatusResponse = await apiRequest('/api/projects/paper-status', {
        method: 'POST',
        body: JSON.stringify({ workIds: [request.paperId] }),
      });
      if (!paperStatusResponse.ok) {
        return { paperMap: {} };
      }
      return paperStatusResponse.json();

    case 'createProject':
      const createProjectResponse = await apiRequest('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ name: request.name }),
      });
      if (!createProjectResponse.ok) {
        const createErr = await createProjectResponse.json().catch(() => ({}));
        throw new Error(createErr.error || 'Failed to create project');
      }
      return createProjectResponse.json();

    case 'extractPdfMetadata':
      // Delegate to offscreen document
      if (!request.url) {
        throw new Error('URL is required for PDF extraction');
      }
      try {
        const result = await sendToOffscreen({
          action: 'extractPdfMetadata',
          url: request.url,
        });
        return { paperInfo: result?.paperInfo || null };
      } catch (error) {
        console.error('PDF metadata extraction failed:', error);
        return { paperInfo: null };
      }

    case 'isPdfUrl':
      // Simple URL-based PDF detection (no heavy imports needed)
      const url = (request.url || '').toLowerCase();
      const isPdf = url.endsWith('.pdf') ||
                   url.includes('/pdf/') ||
                   url.includes('.pdf?') ||
                   url.includes('arxiv.org/pdf/') ||
                   (url.includes('biorxiv.org') && url.includes('.full.pdf')) ||
                   (url.includes('medrxiv.org') && url.includes('.full.pdf'));
      return { isPdf };

    case 'uploadPdf':
      // Upload a PDF from URL for a work
      if (!request.workId || !request.pdfUrl) {
        throw new Error('workId and pdfUrl are required');
      }

      try {
        // Use offscreen document to fetch and process PDF
        const pdfData = await sendToOffscreen({
          action: 'processPdf',
          url: request.pdfUrl,
        });

        if (!pdfData || pdfData.error) {
          throw new Error(pdfData?.error || 'Failed to process PDF');
        }

        // Upload to server
        const uploadResponse = await uploadPdfToServer(request.workId, pdfData);

        if (!uploadResponse.ok) {
          const error = await uploadResponse.json().catch(() => ({}));
          throw new Error(error.error || 'Failed to upload PDF');
        }

        const uploadResult = await uploadResponse.json();
        return {
          success: true,
          pdfUrl: uploadResult.pdfUrl,
          isDuplicate: uploadResult.isDuplicate,
          compressionRatio: pdfData.compressionRatio,
        };
      } catch (error) {
        console.error('PDF upload failed:', error);
        throw error;
      }

    case 'checkCanUpload':
      // Check if user can upload a PDF for this work
      if (!request.workId) {
        throw new Error('workId is required');
      }
      const shortWorkId = request.workId.replace(/^https:\/\/openalex\.org\//, '');
      const canUploadResponse = await apiRequest(`/api/works/${shortWorkId}/can-upload`);
      if (!canUploadResponse.ok) {
        return { canUpload: false, reason: 'Failed to check eligibility' };
      }
      return canUploadResponse.json();

    case 'getAutoSaveSettings':
      return getAutoSaveSettings();

    case 'setAutoSaveSettings':
      await chrome.storage.local.set({ autoSaveSettings: request.settings });
      return { success: true };

    case 'getCachedPaper': {
      // Return pre-fetched paper data for the given tab
      const cached = tabPaperCache.get(request.tabId);
      if (!cached) return { hit: false };
      // Wait for the pre-fetch to finish if still pending (max 3s timeout)
      if (cached.status === 'pending' && cached.promise) {
        await Promise.race([
          cached.promise,
          new Promise(r => setTimeout(r, 3000)),
        ]);
      }
      if (cached.status !== 'ready') return { hit: false };
      return {
        hit: true,
        paperInfo: cached.paperInfo,
        openalexData: cached.openalexData,
      };
    }

    default:
      throw new Error(`Unknown action: ${request.action}`);
  }
}

// ──────────────────────────────────────────────────
// Dynamic Icon + Background Pre-fetch
// ──────────────────────────────────────────────────

function setIconForTab(tabId, paperDetected) {
  if (paperDetected) {
    chrome.action.setBadgeText({ text: '+', tabId }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: '#16a34a', tabId }).catch(() => {});
  } else {
    chrome.action.setBadgeText({ text: '', tabId }).catch(() => {});
  }
}

// Per-tab cache for pre-fetched paper data
// { tabId: { paperInfo, openalexData, status: 'pending'|'ready'|'error', promise } }
const tabPaperCache = new Map();

// Clean up cache when tabs close
chrome.tabs.onRemoved.addListener((tabId) => {
  tabPaperCache.delete(tabId);
});

/**
 * Get paper info from content script, injecting if needed.
 */
async function getPaperInfoFromTab(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { action: 'getPaperInfo' });
  } catch {
    // Content script not loaded, inject and retry
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content-scripts/paper-detector.js'],
      });
      await new Promise(r => setTimeout(r, 300));
      return await chrome.tabs.sendMessage(tabId, { action: 'getPaperInfo' });
    } catch {
      return null;
    }
  }
}

/**
 * Resolve IEEE article/arnumber types to DOI by fetching the document page.
 */
async function resolveIEEEPaperInfo(paperInfo) {
  if (paperInfo.type !== 'ieee_article' && paperInfo.type !== 'ieee_arnumber') {
    return paperInfo;
  }
  try {
    const docUrl = `https://ieeexplore.ieee.org/document/${paperInfo.id}`;
    const res = await fetch(docUrl);
    if (res.ok) {
      const html = await res.text();
      const doiMatch = html.match(/<meta\s+name="citation_doi"\s+content="([^"]+)"/i)
        || html.match(/"doi":"(10\.[^"]+)"/);
      if (doiMatch) {
        const doi = doiMatch[1].replace(/^https?:\/\/doi\.org\//, '');
        if (doi.startsWith('10.')) {
          return { type: 'doi', id: doi, source: 'ieee', url: docUrl };
        }
      }
      // DOI not found, try title
      const titleMatch = html.match(/<meta\s+name="citation_title"\s+content="([^"]+)"/i);
      if (titleMatch && titleMatch[1].length > 10) {
        return { type: 'title_search', id: titleMatch[1], source: 'ieee', url: docUrl, metadata: { title: titleMatch[1] } };
      }
    }
  } catch (e) {
    console.error('[Paperswipe] IEEE document page fetch failed:', e);
  }
  return paperInfo;
}

/**
 * Pre-fetch OpenAlex data in the background for a detected paper.
 */
async function prefetchPaperData(tabId, paperInfo) {
  const cacheEntry = { paperInfo, openalexData: null, status: 'pending', promise: null };

  // Create the fetch promise
  cacheEntry.promise = (async () => {
    try {
      // Resolve IEEE types first
      const resolved = await resolveIEEEPaperInfo(paperInfo);
      cacheEntry.paperInfo = resolved;

      // Skip OpenAlex lookup for title-only (popup shows search UI instead)
      if (resolved.type === 'title_search') {
        cacheEntry.status = 'ready';
        return;
      }

      const openalexData = await lookupPaperOA(resolved);
      cacheEntry.openalexData = openalexData;
      cacheEntry.status = 'ready';
    } catch (e) {
      console.error('[Paperswipe] Background pre-fetch failed:', e);
      cacheEntry.status = 'error';
    }
  })();

  tabPaperCache.set(tabId, cacheEntry);
}

// Detect papers on every tab load, update icon, and pre-fetch metadata
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return;
  if (!tab.url || !tab.url.startsWith('http')) return;

  // Clear stale cache for this tab
  tabPaperCache.delete(tabId);

  try {
    const paperInfo = await getPaperInfoFromTab(tabId);
    setIconForTab(tabId, !!paperInfo);

    // Pre-fetch OpenAlex metadata in background if paper detected
    if (paperInfo) {
      prefetchPaperData(tabId, paperInfo);
    }
  } catch {
    setIconForTab(tabId, false);
  }
});

// Update icon when switching tabs (cache already populated)
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const cached = tabPaperCache.get(tabId);
  if (cached) {
    setIconForTab(tabId, true);
    return;
  }
  // No cache — check content script directly
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url || !tab.url.startsWith('http')) {
      setIconForTab(tabId, false);
      return;
    }
    let paperInfo;
    try {
      paperInfo = await chrome.tabs.sendMessage(tabId, { action: 'getPaperInfo' });
    } catch {
      setIconForTab(tabId, false);
      return;
    }
    setIconForTab(tabId, !!paperInfo);
  } catch {
    setIconForTab(tabId, false);
  }
});

// ──────────────────────────────────────────────────
// Auto-Save
// ──────────────────────────────────────────────────

const AUTO_SAVE_DEFAULTS = {
  enabled: false,
  target: 'hot',       // 'hot' | 'project'
  projectId: null,
  projectName: null,
};

async function getAutoSaveSettings() {
  const result = await chrome.storage.local.get('autoSaveSettings');
  return result.autoSaveSettings || { ...AUTO_SAVE_DEFAULTS };
}

// URL debounce cache: URL -> timestamp (avoid re-processing within 60s)
const autoSaveCache = new Map();
const AUTO_SAVE_COOLDOWN = 60_000;

function setBadge(tabId, type) {
  const badges = {
    saved:  { text: '✓', color: '#16a34a' },
    exists: { text: '•', color: '#6b7280' },
    error:  { text: '!', color: '#dc2626' },
  };
  const badge = badges[type] || badges.saved;
  chrome.action.setBadgeText({ text: badge.text, tabId });
  chrome.action.setBadgeBackgroundColor({ color: badge.color, tabId });
}

function clearBadge(tabId) {
  // Restore the "+" badge if a paper is still cached for this tab
  const cached = tabPaperCache.get(tabId);
  if (cached) {
    chrome.action.setBadgeText({ text: '+', tabId });
    chrome.action.setBadgeBackgroundColor({ color: '#16a34a', tabId });
  } else {
    chrome.action.setBadgeText({ text: '', tabId });
  }
}

// Listen for tab loads to auto-save detected papers
// Uses the pre-fetched cache from icon detection instead of re-detecting
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return;
  if (!tab.url || !tab.url.startsWith('http')) return;

  try {
    const settings = await getAutoSaveSettings();
    if (!settings.enabled) return;

    // Debounce: skip if we processed this URL recently
    const now = Date.now();
    const lastProcessed = autoSaveCache.get(tab.url);
    if (lastProcessed && (now - lastProcessed) < AUTO_SAVE_COOLDOWN) return;
    autoSaveCache.set(tab.url, now);

    // Clean old cache entries
    for (const [url, ts] of autoSaveCache) {
      if (now - ts > AUTO_SAVE_COOLDOWN * 2) autoSaveCache.delete(url);
    }

    // Check auth
    const auth = await checkAuth();
    if (!auth.authenticated) return;

    // Wait for pre-fetched cache (set by the icon detection listener)
    const cached = tabPaperCache.get(tabId);
    let paperInfo, openalexData;
    if (cached) {
      if (cached.status === 'pending' && cached.promise) await cached.promise;
      paperInfo = cached.paperInfo;
      openalexData = cached.openalexData;
    }

    // Only auto-save confident detections (not title-only or arnumber-only)
    if (!paperInfo || paperInfo.type === 'title_search' || paperInfo.type === 'ieee_arnumber') return;

    // Use cached OpenAlex data, or look up fresh
    if (!openalexData) {
      openalexData = await lookupPaperOA(paperInfo);
    }
    if (!openalexData) return;

    const paperId = getShortIdFromOA(openalexData.id);
    if (!paperId) return;

    // Dedup: check if already saved
    try {
      const statusResponse = await apiRequest(`/api/interactions/${paperId}`);
      if (statusResponse.ok) {
        const status = await statusResponse.json();
        if (status.action) {
          setBadge(tabId, 'exists');
          setTimeout(() => clearBadge(tabId), 5000);
          return;
        }
      }
    } catch {
      // If status check fails, proceed anyway
    }

    // Check quota before saving
    try {
      const quotaResponse = await apiRequest('/api/quota');
      if (quotaResponse.ok) {
        const quota = await quotaResponse.json();
        if (settings.target === 'hot' && quota.subscription_tier === 'free') {
          const remaining = quota.limits.rights - quota.rights_used;
          if (remaining <= 0) return; // Silently skip when quota exhausted
        }
      }
    } catch {
      // Proceed if quota check fails
    }

    // Save the paper
    if (settings.target === 'hot') {
      await apiRequest('/api/interactions', {
        method: 'POST',
        body: JSON.stringify({ paperId, action: 'hot', paper: openalexData }),
      });
    } else if (settings.target === 'project' && settings.projectId) {
      await apiRequest(`/api/projects/${settings.projectId}/papers`, {
        method: 'POST',
        body: JSON.stringify({ paperId, paper: openalexData }),
      });
    } else {
      return; // No valid target configured
    }

    setBadge(tabId, 'saved');
    setTimeout(() => clearBadge(tabId), 5000);
  } catch (error) {
    console.error('[Paperswipe] Auto-save error:', error);
  }
});
