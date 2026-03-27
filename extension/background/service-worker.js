// Background service worker for handling auth and API communication

import { CONFIG, getApiUrl } from '../lib/config.js';
import { lookupPaper as lookupPaperOA, searchOpenAlex } from '../lib/openalex.js';
import { lookupS2 } from '../lib/semantic-scholar.js';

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
          s2Data: request.s2Data || undefined,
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
          s2Data: request.s2Data || undefined,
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
                   (url.includes('medrxiv.org') && url.includes('.full.pdf')) ||
                   (url.includes('neurips.cc') && url.includes('/file/')) ||
                   (url.includes('nips.cc') && url.includes('/file/')) ||
                   url.includes('sciencedirectassets.com');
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

    case 'getCachedPaper': {
      // Ensure session cache is restored before checking
      await cacheRestored;
      const cached = tabPaperCache.get(request.tabId);
      if (!cached) return { hit: false };
      // Wait for pre-fetch or PDF extraction to finish
      if ((cached.status === 'pending' || cached.status === 'extracting') && cached.promise) {
        const timeout = cached.status === 'extracting' ? 15000 : 5000;
        await Promise.race([
          cached.promise,
          new Promise(r => setTimeout(r, timeout)),
        ]);
      }
      // If still extracting after timeout, let popup know
      if (cached.status === 'extracting') return { hit: false, extracting: true };
      if (cached.status !== 'ready') return { hit: false };
      return {
        hit: true,
        paperInfo: cached.paperInfo,
        openalexData: cached.openalexData,
        otherVersions: cached.otherVersions || null,
        s2Data: cached.s2Data || null,
        s2Tried: cached.s2Tried || false,
        s2RateLimited: cached.s2RateLimited || false,
      };
    }

    case 'peekExtractionStatus': {
      // Non-blocking check of extraction status (no waiting on promise)
      await cacheRestored;
      const peeked = tabPaperCache.get(request.tabId);
      if (!peeked) return { status: 'none' };
      if (peeked.status === 'extracting') return { status: 'extracting' };
      if (peeked.status === 'ready') return {
        status: 'ready',
        paperInfo: peeked.paperInfo,
        openalexData: peeked.openalexData,
        otherVersions: peeked.otherVersions || null,
        s2Data: peeked.s2Data || null,
        s2Tried: peeked.s2Tried || false,
        s2RateLimited: peeked.s2RateLimited || false,
      };
      return { status: peeked.status };
    }

    case 'fetchS2Data': {
      // Popup requests S2 data for a paper (when cache missed S2)
      let s2Result = null;
      let rateLimited = false;
      try {
        s2Result = await lookupS2(request.paperInfo);
      } catch (e) {
        if (e?.message === 'S2_RATE_LIMITED') rateLimited = true;
        else console.warn('[Paperswipe] fetchS2Data lookup failed:', e);
      }
      // Try DOI fallback if initial lookup failed and not rate-limited
      if (!s2Result && !rateLimited && request.doi) {
        const doi = request.doi.replace(/^https?:\/\/doi\.org\//, '');
        if (doi.startsWith('10.')) {
          try {
            s2Result = await lookupS2({ type: 'doi', id: doi, title: request.title });
          } catch (e) {
            if (e?.message === 'S2_RATE_LIMITED') rateLimited = true;
            else console.warn('[Paperswipe] fetchS2Data DOI retry failed:', e);
          }
        }
      }
      // Try title search as last resort (uses separate rate limit pool)
      if (!s2Result && !rateLimited && request.title) {
        try {
          s2Result = await lookupS2({ type: 'title_search', id: request.title });
        } catch (e) {
          if (e?.message === 'S2_RATE_LIMITED') rateLimited = true;
          else console.warn('[Paperswipe] fetchS2Data title retry failed:', e);
        }
      }
      // Update tab cache if available
      if (s2Result && request.tabId) {
        const entry = tabPaperCache.get(request.tabId);
        if (entry) {
          entry.s2Data = s2Result;
          entry.s2Tried = true;
          persistCache();
        }
      }
      return { s2Data: s2Result, rateLimited };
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
// In-memory: { tabId: { paperInfo, openalexData, status: 'pending'|'ready'|'error', promise } }
const tabPaperCache = new Map();

// Persist cache to chrome.storage.session so it survives service worker restarts
async function persistCache() {
  const data = {};
  for (const [tabId, entry] of tabPaperCache) {
    if (entry.status === 'ready') {
      data[tabId] = { paperInfo: entry.paperInfo, openalexData: entry.openalexData, otherVersions: entry.otherVersions || null, s2Data: entry.s2Data || null, s2Tried: entry.s2Tried || false };
    }
  }
  await chrome.storage.session.set({ tabPaperCache: data }).catch(() => {});
}

// Restore cache from chrome.storage.session on service worker startup
const cacheRestored = (async () => {
  try {
    const result = await chrome.storage.session.get('tabPaperCache');
    const stored = result.tabPaperCache || {};
    for (const [tabId, entry] of Object.entries(stored)) {
      const id = Number(tabId);
      if (!tabPaperCache.has(id)) {
        tabPaperCache.set(id, {
          paperInfo: entry.paperInfo,
          openalexData: entry.openalexData,
          otherVersions: entry.otherVersions || null,
          s2Data: entry.s2Data || null,
          s2Tried: entry.s2Tried || false,
          status: 'ready',
          promise: null,
        });
      }
    }
  } catch {}
})();

// Clean up cache when tabs close
chrome.tabs.onRemoved.addListener((tabId) => {
  tabPaperCache.delete(tabId);
  persistCache();
});

/**
 * Detect paper info from a PDF URL using URL pattern matching.
 */
function detectPaperFromPdfUrl(url) {
  if (!url) return null;
  // arXiv
  const arxiv = url.match(/arxiv\.org\/pdf\/(\d{4}\.\d{4,5}(?:v\d+)?)/i);
  if (arxiv) return { type: 'arxiv', id: arxiv[1], source: 'pdf_url' };
  // bioRxiv/medRxiv
  const biorxiv = url.match(/(bio|med)rxiv\.org\/content\/.+?\/(\d{4}\.\d{2}\.\d{2}\.\d+)/i);
  if (biorxiv) return { type: 'doi', id: `10.1101/${biorxiv[2]}`, source: 'pdf_url' };
  // DOI in URL path
  const doi = url.match(/\/(10\.\d{4,}\/[^\s?#/]+(?:\/[^\s?#/]+)*)/);
  if (doi) return { type: 'doi', id: doi[1], source: 'pdf_url' };
  // CVF (CVPR, ICCV, ECCV, WACV)
  const cvf = url.match(/\/papers\/(.+?)_(?:CVPR|ICCV|ECCV|WACV)_\d{4}_paper\.pdf/i);
  if (cvf) {
    const title = cvf[1].split('_').slice(1).join(' ');
    if (title && title.length > 5) return { type: 'title_search', id: title, source: 'pdf_url', metadata: { title } };
  }
  // IEEE Xplore
  const ieee = url.match(/ieeexplore\.ieee\.org\/.*?\/(\d{7,})\.pdf/i);
  if (ieee) return { type: 'ieee_article', id: ieee[1].replace(/^0+/, ''), source: 'pdf_url' };
  // NeurIPS / NIPS
  const neurips = url.match(/(?:proceedings\.neurips\.cc|papers\.nips\.cc)\/paper_files\/paper\/(\d{4})\/file\/([a-f0-9]+)/i);
  if (neurips) return { type: 'neurips_pdf', id: neurips[2], year: neurips[1], source: 'pdf_url' };
  // ScienceDirect / Elsevier (PII in URL path or query param)
  const sdPath = url.match(/sciencedirect(?:assets)?\.com\/.*?1-s2\.0-(S\d{16,})/i);
  if (sdPath) return { type: 'sciencedirect_pii', id: sdPath[1], source: 'pdf_url' };
  const sdQuery = url.match(/[?&]pii=(S\d{16,})/i);
  if (sdQuery) return { type: 'sciencedirect_pii', id: sdQuery[1], source: 'pdf_url' };
  return null;
}

/**
 * Check if a URL looks like a direct PDF link on an unrecognized host.
 * Only called after detectPaperFromPdfUrl() already returned null.
 * Conservative: skips non-academic domains to avoid unnecessary fetches.
 */
function looksLikePdfUrl(url) {
  if (!url) return false;
  const lower = url.toLowerCase();

  const hasPdfSignal = lower.endsWith('.pdf') ||
    lower.includes('.pdf?') ||
    lower.includes('.pdf#') ||
    /\/pdfs?\//.test(lower);

  if (!hasPdfSignal) return false;

  try {
    const hostname = new URL(url).hostname;
    const blocklist = [
      'google.com', 'youtube.com', 'amazon.com', 'facebook.com',
      'twitter.com', 'x.com', 'reddit.com', 'instagram.com',
      'linkedin.com', 'apple.com', 'microsoft.com', 'github.com',
      'stackoverflow.com', 'wikipedia.org', 'dropbox.com',
    ];
    if (blocklist.some(d => hostname === d || hostname.endsWith('.' + d))) return false;
  } catch {
    return false;
  }

  return true;
}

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
 * Resolve NeurIPS PDF types to DOI/title by fetching the abstract page.
 */
async function resolveNeurIPSPaperInfo(paperInfo) {
  if (paperInfo.type !== 'neurips_pdf') return paperInfo;
  try {
    const hash = paperInfo.id;
    const year = paperInfo.year;
    for (const suffix of ['Abstract-Conference.html', 'Abstract.html']) {
      const absUrl = `https://proceedings.neurips.cc/paper_files/paper/${year}/hash/${hash}-${suffix}`;
      const res = await fetch(absUrl);
      if (res.ok) {
        const html = await res.text();
        const doiMatch = html.match(/<meta\s+name="citation_doi"\s+content="([^"]+)"/i);
        if (doiMatch) {
          const doi = doiMatch[1].replace(/^https?:\/\/doi\.org\//, '');
          if (doi.startsWith('10.')) {
            return { type: 'doi', id: doi, source: 'neurips', url: absUrl };
          }
        }
        const titleMatch = html.match(/<meta\s+name="citation_title"\s+content="([^"]+)"/i)
          || html.match(/<title>([^<]+)<\/title>/i);
        if (titleMatch && titleMatch[1].length > 10) {
          const title = titleMatch[1].replace(/\s*\|\s*NeurIPS.*$/i, '').trim();
          return { type: 'title_search', id: title, source: 'neurips', url: absUrl, metadata: { title } };
        }
      }
    }
  } catch (e) {
    console.error('[Paperswipe] NeurIPS abstract page fetch failed:', e);
  }
  return paperInfo;
}

/**
 * Resolve ScienceDirect PII types to DOI by fetching the article page.
 */
async function resolveScienceDirectPaperInfo(paperInfo) {
  if (paperInfo.type !== 'sciencedirect_pii') return paperInfo;
  try {
    const articleUrl = `https://www.sciencedirect.com/science/article/pii/${paperInfo.id}`;
    const res = await fetch(articleUrl);
    if (res.ok) {
      const html = await res.text();
      const doiMatch = html.match(/<meta\s+name="citation_doi"\s+content="([^"]+)"/i);
      if (doiMatch) {
        const doi = doiMatch[1].replace(/^https?:\/\/doi\.org\//, '');
        if (doi.startsWith('10.')) {
          return { type: 'doi', id: doi, source: 'sciencedirect', url: articleUrl };
        }
      }
      const titleMatch = html.match(/<meta\s+name="citation_title"\s+content="([^"]+)"/i);
      if (titleMatch && titleMatch[1].length > 10) {
        return { type: 'title_search', id: titleMatch[1], source: 'sciencedirect', url: articleUrl, metadata: { title: titleMatch[1] } };
      }
    }
  } catch (e) {
    console.error('[Paperswipe] ScienceDirect article page fetch failed:', e);
  }
  return paperInfo;
}

/**
 * Pre-fetch OpenAlex data in the background for a detected paper.
 */
async function prefetchPaperData(tabId, paperInfo) {
  const cacheEntry = { paperInfo, openalexData: null, otherVersions: null, s2Data: null, s2Tried: false, s2RateLimited: false, status: 'pending', promise: null };

  // Create the fetch promise
  cacheEntry.promise = (async () => {
    try {
      // Resolve special types (IEEE, NeurIPS, ScienceDirect) to DOI/title first
      let resolved = await resolveIEEEPaperInfo(paperInfo);
      resolved = await resolveNeurIPSPaperInfo(resolved);
      resolved = await resolveScienceDirectPaperInfo(resolved);
      cacheEntry.paperInfo = resolved;

      // Run OpenAlex + S2 lookups in parallel so both are ready before popup renders
      const oaPromise = (async () => {
        if (resolved.type === 'title_search') {
          const results = await searchOpenAlex(`"${resolved.id}"`);
          const match = results.find(r =>
            r.title?.toLowerCase() === resolved.id.toLowerCase()
          ) || null;
          return match;
        }
        return lookupPaperOA(resolved);
      })();

      let s2RateLimited = false;
      const s2Promise = lookupS2(resolved).catch(e => {
        if (e?.message === 'S2_RATE_LIMITED') s2RateLimited = true;
        else console.warn('[Paperswipe] S2 lookup failed:', e);
        return null;
      });

      let [openalexData, s2Data] = await Promise.all([oaPromise, s2Promise]);

      // If S2 missed but not rate-limited, retry with DOI or title from OpenAlex
      if (!s2Data && !s2RateLimited && openalexData) {
        // Try DOI first
        if (openalexData.doi) {
          const doi = openalexData.doi.replace(/^https?:\/\/doi\.org\//, '');
          if (doi.startsWith('10.')) {
            try {
              s2Data = await lookupS2({ type: 'doi', id: doi, title: openalexData.title });
            } catch (e) {
              if (e?.message === 'S2_RATE_LIMITED') s2RateLimited = true;
              else console.warn('[Paperswipe] S2 DOI retry failed:', e);
            }
          }
        }
        // If DOI retry also missed, try title search (uses separate rate limit pool)
        if (!s2Data && !s2RateLimited && openalexData.title) {
          try {
            s2Data = await lookupS2({ type: 'title_search', id: openalexData.title });
          } catch (e) {
            if (e?.message === 'S2_RATE_LIMITED') s2RateLimited = true;
            else console.warn('[Paperswipe] S2 title retry failed:', e);
          }
        }
      }

      cacheEntry.openalexData = openalexData;
      // If rate-limited, leave s2Tried false so popup can retry after cooldown
      cacheEntry.s2Tried = !s2RateLimited;
      cacheEntry.s2RateLimited = s2RateLimited;
      if (s2Data) {
        cacheEntry.s2Data = s2Data;
      } else {
      }
      cacheEntry.status = 'ready';
      persistCache();

      // Enrich in background: other versions (refinement search)
      if (openalexData?.title) {
        searchOpenAlex(`"${openalexData.title}"`).then(results => {
          const otherVersions = results.filter(r =>
            r.id !== openalexData.id
            && r.title?.toLowerCase() === openalexData.title.toLowerCase()
          );
          if (otherVersions.length > 0) {
            cacheEntry.otherVersions = otherVersions;
            persistCache();
          }
        }).catch(e => console.warn('[Paperswipe] Version pre-fetch failed:', e));
      }
    } catch (e) {
      console.error('[Paperswipe] Background pre-fetch failed:', e);
      cacheEntry.status = 'error';
    }
  })();

  tabPaperCache.set(tabId, cacheEntry);
}

/**
 * Extract paper metadata from an unrecognized PDF URL via the offscreen document,
 * then pre-fetch OpenAlex/S2 data if a paper identifier is found.
 */
async function extractPdfAndPrefetch(tabId, pdfUrl) {
  const cacheEntry = {
    paperInfo: null, openalexData: null, otherVersions: null,
    s2Data: null, s2Tried: false, s2RateLimited: false,
    status: 'extracting', promise: null,
  };

  cacheEntry.promise = (async () => {
    try {
      // Step 1: Extract metadata from the PDF via offscreen document
      const result = await sendToOffscreen({
        action: 'extractPdfMetadata',
        url: pdfUrl,
      });

      const paperInfo = result?.paperInfo;
      if (!paperInfo) {
        cacheEntry.status = 'error';
        return;
      }

      cacheEntry.paperInfo = paperInfo;
      setIconForTab(tabId, true);

      // Step 2: Resolve special types (IEEE, NeurIPS) to DOI/title
      let resolved = await resolveIEEEPaperInfo(paperInfo);
      resolved = await resolveNeurIPSPaperInfo(resolved);
      cacheEntry.paperInfo = resolved;

      // Step 3: Run OpenAlex + S2 lookups in parallel
      const oaPromise = (async () => {
        if (resolved.type === 'title_search') {
          const results = await searchOpenAlex(`"${resolved.id}"`);
          return results.find(r =>
            r.title?.toLowerCase() === resolved.id.toLowerCase()
          ) || null;
        }
        return lookupPaperOA(resolved);
      })();

      let s2RateLimited = false;
      const s2Promise = lookupS2(resolved).catch(e => {
        if (e?.message === 'S2_RATE_LIMITED') s2RateLimited = true;
        return null;
      });

      let [openalexData, s2Data] = await Promise.all([oaPromise, s2Promise]);

      // S2 retry with DOI or title from OpenAlex
      if (!s2Data && !s2RateLimited && openalexData) {
        if (openalexData.doi) {
          const doi = openalexData.doi.replace(/^https?:\/\/doi\.org\//, '');
          if (doi.startsWith('10.')) {
            try { s2Data = await lookupS2({ type: 'doi', id: doi, title: openalexData.title }); }
            catch (e) { if (e?.message === 'S2_RATE_LIMITED') s2RateLimited = true; }
          }
        }
        if (!s2Data && !s2RateLimited && openalexData.title) {
          try { s2Data = await lookupS2({ type: 'title_search', id: openalexData.title }); }
          catch (e) { if (e?.message === 'S2_RATE_LIMITED') s2RateLimited = true; }
        }
      }

      cacheEntry.openalexData = openalexData;
      cacheEntry.s2Tried = !s2RateLimited;
      cacheEntry.s2RateLimited = s2RateLimited;
      if (s2Data) cacheEntry.s2Data = s2Data;
      cacheEntry.status = 'ready';
      persistCache();

      // Enrich: other versions
      if (openalexData?.title) {
        searchOpenAlex(`"${openalexData.title}"`).then(results => {
          const otherVersions = results.filter(r =>
            r.id !== openalexData.id
            && r.title?.toLowerCase() === openalexData.title.toLowerCase()
          );
          if (otherVersions.length > 0) {
            cacheEntry.otherVersions = otherVersions;
            persistCache();
          }
        }).catch(() => {});
      }
    } catch (e) {
      console.error('[Paperswipe] PDF extraction + prefetch failed:', e);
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
    let paperInfo = await getPaperInfoFromTab(tabId);

    // Fallback: try URL-based detection for PDF pages
    if (!paperInfo && /\.pdf(\?|#|$)/i.test(tab.url)) {
      paperInfo = detectPaperFromPdfUrl(tab.url);
    }

    setIconForTab(tabId, !!paperInfo);

    // Pre-fetch OpenAlex metadata in background if paper detected
    if (paperInfo) {
      prefetchPaperData(tabId, paperInfo);
    } else if (looksLikePdfUrl(tab.url)) {
      // Unrecognized PDF: extract metadata via offscreen document
      extractPdfAndPrefetch(tabId, tab.url);
    }
  } catch {
    setIconForTab(tabId, false);
  }
});

// Update icon when switching tabs (cache already populated)
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  await cacheRestored;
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
