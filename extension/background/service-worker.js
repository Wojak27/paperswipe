// Background service worker for handling auth and API communication

import { CONFIG, getApiUrl } from '../lib/config.js';

// Storage keys
const STORAGE_KEYS = {
  ACCESS_TOKEN: 'accessToken',
  REFRESH_TOKEN: 'refreshToken',
  USER: 'user',
};

/**
 * Get stored auth tokens
 */
async function getAuthTokens() {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.ACCESS_TOKEN,
    STORAGE_KEYS.REFRESH_TOKEN,
  ]);
  return {
    accessToken: result[STORAGE_KEYS.ACCESS_TOKEN],
    refreshToken: result[STORAGE_KEYS.REFRESH_TOKEN],
  };
}

/**
 * Store auth tokens
 */
async function setAuthTokens(accessToken, refreshToken) {
  await chrome.storage.local.set({
    [STORAGE_KEYS.ACCESS_TOKEN]: accessToken,
    [STORAGE_KEYS.REFRESH_TOKEN]: refreshToken,
  });
}

/**
 * Clear auth data
 */
async function clearAuth() {
  await chrome.storage.local.remove([
    STORAGE_KEYS.ACCESS_TOKEN,
    STORAGE_KEYS.REFRESH_TOKEN,
    STORAGE_KEYS.USER,
  ]);
}

/**
 * Make authenticated API request
 */
async function apiRequest(endpoint, options = {}) {
  const { accessToken } = await getAuthTokens();

  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const url = getApiUrl(endpoint);
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...options.headers,
    },
  });

  if (response.status === 401) {
    // Token expired, try to refresh
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      // Retry with new token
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
    throw new Error('Authentication expired');
  }

  return response;
}

/**
 * Refresh access token using refresh token
 */
async function refreshAccessToken() {
  const { refreshToken } = await getAuthTokens();
  if (!refreshToken) {
    await clearAuth();
    return false;
  }

  try {
    const response = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: CONFIG.SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
      await clearAuth();
      return false;
    }

    const data = await response.json();
    await setAuthTokens(data.access_token, data.refresh_token);
    return true;
  } catch (error) {
    console.error('Token refresh failed:', error);
    await clearAuth();
    return false;
  }
}

/**
 * Check if user is authenticated
 */
async function checkAuth() {
  const { accessToken } = await getAuthTokens();
  if (!accessToken) {
    return { authenticated: false, user: null };
  }

  try {
    // Verify token with Supabase
    const response = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: CONFIG.SUPABASE_ANON_KEY,
      },
    });

    if (!response.ok) {
      // Try to refresh
      const refreshed = await refreshAccessToken();
      if (!refreshed) {
        return { authenticated: false, user: null };
      }
      // Check again with new token
      const { accessToken: newToken } = await getAuthTokens();
      const retryResponse = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${newToken}`,
          apikey: CONFIG.SUPABASE_ANON_KEY,
        },
      });
      if (!retryResponse.ok) {
        return { authenticated: false, user: null };
      }
      const user = await retryResponse.json();
      await chrome.storage.local.set({ [STORAGE_KEYS.USER]: user });
      return { authenticated: true, user };
    }

    const user = await response.json();
    await chrome.storage.local.set({ [STORAGE_KEYS.USER]: user });
    return { authenticated: true, user };
  } catch (error) {
    console.error('Auth check failed:', error);
    return { authenticated: false, user: null };
  }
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
      await setAuthTokens(request.accessToken, request.refreshToken);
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

    default:
      throw new Error(`Unknown action: ${request.action}`);
  }
}
