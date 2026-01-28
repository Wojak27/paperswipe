// Popup UI logic

import { lookupPaper, lookupByDoi, getShortId, formatAuthors, formatPublicationInfo, searchOpenAlex } from '../lib/openalex.js';
import { CONFIG } from '../lib/config.js';

// State
let state = {
  paperInfo: null,
  openalexData: null,
  currentAction: null,
  projects: [],
  authenticated: false,
  user: null,
  isOnPdfPage: false,
  canUploadPdf: false,
  uploadInProgress: false,
};

// DOM elements
const elements = {
  loading: document.getElementById('loading'),
  notLoggedIn: document.getElementById('not-logged-in'),
  noPaper: document.getElementById('no-paper'),
  paperFound: document.getElementById('paper-found'),
  error: document.getElementById('error'),
  loginBtn: document.getElementById('login-btn'),
  retryBtn: document.getElementById('retry-btn'),
  paperTitle: document.getElementById('paper-title'),
  paperAuthors: document.getElementById('paper-authors'),
  paperMeta: document.getElementById('paper-meta'),
  currentStatus: document.getElementById('current-status'),
  statusText: document.getElementById('status-text'),
  hotBtn: document.getElementById('hot-btn'),
  projectSelect: document.getElementById('project-select'),
  saveProjectBtn: document.getElementById('save-project-btn'),
  quotaInfo: document.getElementById('quota-info'),
  quotaText: document.getElementById('quota-text'),
  errorMessage: document.getElementById('error-message'),
  searchInput: document.getElementById('search-input'),
  searchBtn: document.getElementById('search-btn'),
  searchResults: document.getElementById('search-results'),
  pdfUploadSection: document.getElementById('pdf-upload-section'),
  uploadPdfBtn: document.getElementById('upload-pdf-btn'),
  uploadProgress: document.getElementById('upload-progress'),
  progressFill: document.getElementById('progress-fill'),
  uploadStatus: document.getElementById('upload-status'),
};

/**
 * Show a specific state and hide others
 */
function showState(stateName) {
  ['loading', 'notLoggedIn', 'noPaper', 'paperFound', 'error'].forEach((name) => {
    const el = elements[name];
    if (el) {
      el.classList.toggle('hidden', name !== stateName);
    }
  });
}

/**
 * Initialize the popup
 */
async function init() {
  showState('loading');

  try {
    // Check authentication first
    const authResult = await chrome.runtime.sendMessage({ action: 'checkAuth' });
    state.authenticated = authResult.authenticated;
    state.user = authResult.user;

    if (!state.authenticated) {
      showState('notLoggedIn');
      return;
    }

    // Get paper info from current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Check if we're on a PDF page
    const pdfCheck = await chrome.runtime.sendMessage({
      action: 'isPdfUrl',
      url: tab.url,
    });
    state.isOnPdfPage = pdfCheck?.isPdf || false;

    // Try to get paper info from content script
    try {
      console.log('[Paperswipe] Requesting paper info from tab:', tab.id, tab.url);
      state.paperInfo = await chrome.tabs.sendMessage(tab.id, { action: 'getPaperInfo' });
      console.log('[Paperswipe] Got paper info:', state.paperInfo);
    } catch (error) {
      // Content script not loaded - try to inject it
      console.log('[Paperswipe] Content script not loaded, injecting...', error.message);
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content-scripts/paper-detector.js']
        });
        // Wait a moment for the script to initialize
        await new Promise(resolve => setTimeout(resolve, 200));
        // Try again
        state.paperInfo = await chrome.tabs.sendMessage(tab.id, { action: 'getPaperInfo' });
        console.log('[Paperswipe] Got paper info after injection:', state.paperInfo);
      } catch (injectError) {
        console.log('[Paperswipe] Injection failed:', injectError.message);
        state.paperInfo = null;
      }
    }

    if (!state.paperInfo) {
      showState('noPaper');
      // Load projects for search results
      await loadProjects();
      return;
    }

    // Look up paper in OpenAlex
    console.log('[Paperswipe] Looking up paper:', state.paperInfo);
    state.openalexData = await lookupPaper(state.paperInfo);
    console.log('[Paperswipe] OpenAlex result:', state.openalexData);

    if (!state.openalexData) {
      // Paper not found in OpenAlex, use page metadata
      console.log('[Paperswipe] Using page metadata:', state.paperInfo?.metadata);
      displayPaperFromMetadata();
    } else {
      console.log('[Paperswipe] Using OpenAlex data, title:', state.openalexData.title);
      displayPaperFromOpenAlex();
    }

    // Load projects and current status in parallel
    await Promise.all([loadProjects(), loadInteractionStatus(), loadQuota()]);

    // Check if we're on a PDF page and can upload
    await checkPdfUploadEligibility();

    showState('paperFound');
  } catch (error) {
    console.error('Initialization error:', error);
    elements.errorMessage.textContent = error.message;
    showState('error');
  }
}

/**
 * Display paper info from page metadata (fallback)
 */
function displayPaperFromMetadata() {
  const meta = state.paperInfo?.metadata || {};
  elements.paperTitle.textContent = meta.title || 'Unknown title';
  elements.paperAuthors.textContent = meta.authors?.join(', ') || 'Unknown authors';
  elements.paperMeta.textContent = `${state.paperInfo?.source || 'Unknown'} • ${meta.publicationDate || 'Unknown date'}`;
}

/**
 * Display paper info from OpenAlex data
 */
function displayPaperFromOpenAlex() {
  const work = state.openalexData;
  const meta = state.paperInfo?.metadata || {};

  console.log('[Paperswipe] Displaying paper - work.title:', work.title, 'meta.title:', meta.title);

  // Use OpenAlex title, fall back to metadata
  const title = work.title || meta.title;
  elements.paperTitle.textContent = title || 'Unknown title';

  // Use OpenAlex authors, fall back to metadata
  const authors = formatAuthors(work.authorships);
  if (authors === 'Unknown authors' && meta.authors?.length > 0) {
    elements.paperAuthors.textContent = meta.authors.join(', ');
  } else {
    elements.paperAuthors.textContent = authors;
  }

  const pubInfo = formatPublicationInfo(work);
  elements.paperMeta.textContent = pubInfo || `${state.paperInfo?.source || 'Unknown'} • ${meta.publicationDate || 'Unknown date'}`;
}

/**
 * Load user's projects
 */
async function loadProjects() {
  try {
    const result = await chrome.runtime.sendMessage({ action: 'getProjects' });

    if (result.error) {
      console.error('Projects API error:', result.error);
      state.projects = [];
      return;
    }

    state.projects = result.projects || [];

    // Populate project dropdown
    elements.projectSelect.innerHTML = '<option value="">Save to project...</option>';
    state.projects.forEach((project) => {
      const option = document.createElement('option');
      option.value = project.id;
      option.textContent = project.name + (project.is_default ? ' (default)' : '');
      elements.projectSelect.appendChild(option);
    });
  } catch (error) {
    console.error('Failed to load projects:', error);
    state.projects = [];
  }
}

/**
 * Load current interaction status for this paper
 */
async function loadInteractionStatus() {
  const paperId = getPaperId();
  if (!paperId) return;

  try {
    const result = await chrome.runtime.sendMessage({
      action: 'getInteractionStatus',
      paperId,
    });
    state.currentAction = result.action;
    updateStatusDisplay();
  } catch (error) {
    console.error('Failed to load interaction status:', error);
  }
}

/**
 * Load quota info
 */
async function loadQuota() {
  try {
    const quota = await chrome.runtime.sendMessage({ action: 'getQuota' });

    if (quota.subscription_tier === 'free') {
      const remaining = quota.limits.rights - quota.rights_used;
      elements.quotaText.textContent = `${remaining} hot swipes remaining today`;
      elements.quotaInfo.classList.remove('hidden');

      if (remaining <= 2) {
        elements.quotaInfo.classList.add('warning');
      }
    }
  } catch (error) {
    console.error('Failed to load quota:', error);
  }
}

/**
 * Get the paper ID (OpenAlex short ID or fallback)
 */
function getPaperId() {
  if (state.openalexData?.id) {
    return getShortId(state.openalexData.id);
  }
  // Fallback: use source + id as identifier
  if (state.paperInfo) {
    return `${state.paperInfo.source}:${state.paperInfo.id}`;
  }
  return null;
}

/**
 * Update the status display based on current action
 */
function updateStatusDisplay() {
  if (state.currentAction) {
    elements.currentStatus.classList.remove('hidden');
    const actionLabel = state.currentAction === 'hot' ? 'In Today\'s Hot' : 'Bookmarked';
    elements.statusText.textContent = `✓ ${actionLabel}`;

    // Update hot button to show "Remove" state
    elements.hotBtn.classList.add('saved');
    elements.hotBtn.querySelector('.label').textContent = 'Remove from Hot';
  } else {
    elements.currentStatus.classList.add('hidden');
    elements.hotBtn.classList.remove('saved');
    elements.hotBtn.querySelector('.label').textContent = 'Add to Hot';
  }
}

/**
 * Handle hot button click
 */
async function handleHotClick() {
  const paperId = getPaperId();
  if (!paperId) return;

  elements.hotBtn.classList.add('loading');
  elements.hotBtn.disabled = true;

  try {
    if (state.currentAction === 'hot') {
      // Remove from hot
      await chrome.runtime.sendMessage({
        action: 'removeInteraction',
        paperId,
      });
      state.currentAction = null;
    } else {
      // Add to hot
      await chrome.runtime.sendMessage({
        action: 'saveInteraction',
        paperId,
        interactionAction: 'hot',
        paper: state.openalexData,
      });
      state.currentAction = 'hot';

      // Auto-upload PDF if on a PDF page
      await tryAutoUploadPdf();
    }
    updateStatusDisplay();
    await loadQuota(); // Refresh quota
  } catch (error) {
    console.error('Failed to save/remove:', error);
    alert(error.message);
  } finally {
    elements.hotBtn.classList.remove('loading');
    elements.hotBtn.disabled = false;
  }
}

/**
 * Handle project selection change
 */
function handleProjectChange() {
  elements.saveProjectBtn.disabled = !elements.projectSelect.value;
}

/**
 * Handle save to project click
 */
async function handleSaveToProject() {
  const projectId = elements.projectSelect.value;
  const paperId = getPaperId();
  if (!projectId || !paperId) return;

  elements.saveProjectBtn.classList.add('loading');
  elements.saveProjectBtn.disabled = true;

  try {
    await chrome.runtime.sendMessage({
      action: 'addToProject',
      projectId,
      paperId,
      paper: state.openalexData,
    });

    // Auto-upload PDF if on a PDF page
    await tryAutoUploadPdf();

    // Show success feedback
    const originalText = elements.saveProjectBtn.textContent;
    elements.saveProjectBtn.textContent = '✓ Saved';
    setTimeout(() => {
      elements.saveProjectBtn.textContent = originalText;
      elements.projectSelect.value = '';
      elements.saveProjectBtn.disabled = true;
    }, 1500);
  } catch (error) {
    console.error('Failed to save to project:', error);
    alert(error.message);
  } finally {
    elements.saveProjectBtn.classList.remove('loading');
  }
}

/**
 * Try to automatically upload PDF if on a PDF page
 * This runs silently in the background after saving a paper
 */
async function tryAutoUploadPdf() {
  // Only try if we're on a PDF page and have OpenAlex data
  if (!state.isOnPdfPage || !state.openalexData?.id) {
    return;
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return;

    // Check if upload is allowed (work exists in DB, no existing PDF)
    const canUploadResult = await chrome.runtime.sendMessage({
      action: 'checkCanUpload',
      workId: state.openalexData.id,
    });

    if (!canUploadResult?.canUpload) {
      return; // Can't upload, silently skip
    }

    // Upload the PDF in the background
    console.log('Auto-uploading PDF...');
    const result = await chrome.runtime.sendMessage({
      action: 'uploadPdf',
      workId: state.openalexData.id,
      pdfUrl: tab.url,
    });

    if (result.success) {
      console.log('PDF auto-uploaded successfully');
    }
  } catch (error) {
    // Silently fail - PDF upload is a nice-to-have, not critical
    console.error('Auto PDF upload failed:', error);
  }
}

/**
 * Handle login button click
 */
function handleLogin() {
  // Open the extension auth page - it will redirect to login if needed
  // After successful auth, the auth-listener content script will capture tokens
  chrome.tabs.create({ url: `${CONFIG.APP_URL}/extension-auth` });

  // Close the popup - the user will be redirected after login
  window.close();
}

/**
 * Handle retry button click
 */
function handleRetry() {
  init();
}

/**
 * Handle search
 */
async function handleSearch() {
  const query = elements.searchInput.value.trim();
  if (!query) return;

  elements.searchBtn.disabled = true;
  elements.searchResults.classList.remove('hidden');
  elements.searchResults.innerHTML = '<div class="search-loading"><div class="spinner"></div></div>';

  try {
    // Check if it's a DOI
    const doiMatch = query.match(/10\.\d{4,}\/[^\s]+/);
    if (doiMatch) {
      const paper = await lookupByDoi(doiMatch[0]);
      if (paper) {
        displaySearchResults([paper]);
        return;
      }
    }

    // Check if it's an arXiv ID
    const arxivMatch = query.match(/(\d{4}\.\d{4,5})/);
    if (arxivMatch) {
      const paper = await lookupPaper({ type: 'arxiv', id: arxivMatch[1] });
      if (paper) {
        displaySearchResults([paper]);
        return;
      }
    }

    // Otherwise, search by title
    const results = await searchOpenAlex(query);
    displaySearchResults(results);
  } catch (error) {
    console.error('Search error:', error);
    elements.searchResults.innerHTML = '<div class="search-error">Search failed. Please try again.</div>';
  } finally {
    elements.searchBtn.disabled = false;
  }
}

/**
 * Display search results
 */
function displaySearchResults(results) {
  if (!results || results.length === 0) {
    elements.searchResults.innerHTML = '<div class="search-empty">No papers found. Try a different search.</div>';
    return;
  }

  elements.searchResults.innerHTML = results.slice(0, 5).map(paper => {
    const title = paper.title || 'Untitled';
    const authors = formatAuthors(paper.authorships);
    const year = paper.publication_year || '';
    const citations = paper.cited_by_count || 0;

    return `
      <div class="search-result" data-id="${getShortId(paper.id)}">
        <div class="search-result-title">${escapeHtml(title)}</div>
        <div class="search-result-meta">${escapeHtml(authors)} • ${year} • ${citations} citations</div>
      </div>
    `;
  }).join('');

  // Store results for click handling
  window._searchResults = results.slice(0, 5);

  // Add click handlers
  elements.searchResults.querySelectorAll('.search-result').forEach((el, index) => {
    el.addEventListener('click', () => selectSearchResult(index));
  });
}

/**
 * Handle search result selection
 */
async function selectSearchResult(index) {
  const paper = window._searchResults[index];
  if (!paper) return;

  state.openalexData = paper;
  state.paperInfo = {
    type: 'openalex',
    id: getShortId(paper.id),
    source: 'search',
    url: window.location.href,
  };

  displayPaperFromOpenAlex();
  await Promise.all([loadInteractionStatus(), loadQuota()]);
  showState('paperFound');
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Check if we're on a PDF page and show status
 */
async function checkPdfUploadEligibility() {
  // If we're on a PDF page with OpenAlex data, show PDF status
  if (state.isOnPdfPage && state.openalexData?.id) {
    try {
      const canUploadResult = await chrome.runtime.sendMessage({
        action: 'checkCanUpload',
        workId: state.openalexData.id,
      });

      state.canUploadPdf = canUploadResult?.canUpload || false;

      // Show PDF status section
      elements.pdfUploadSection.classList.remove('hidden');

      if (state.canUploadPdf) {
        // PDF will be uploaded when saving
        elements.uploadPdfBtn.querySelector('.label').textContent = 'PDF will be saved';
        elements.uploadPdfBtn.disabled = true;
        elements.uploadPdfBtn.classList.add('info');
      } else if (canUploadResult?.existingPdf) {
        // PDF already uploaded
        elements.uploadPdfBtn.querySelector('.label').textContent = 'PDF already saved';
        elements.uploadPdfBtn.disabled = true;
        elements.uploadPdfBtn.classList.add('success');
      }
    } catch (error) {
      console.error('Failed to check upload eligibility:', error);
      state.canUploadPdf = false;
    }
  }
}

/**
 * Handle PDF upload button click
 */
async function handlePdfUpload() {
  if (state.uploadInProgress || !state.canUploadPdf) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const workId = state.openalexData?.id;

  if (!workId || !tab.url) {
    alert('Cannot upload: missing paper or PDF information');
    return;
  }

  state.uploadInProgress = true;
  elements.uploadPdfBtn.disabled = true;
  elements.uploadProgress.classList.remove('hidden');
  updateUploadProgress(10, 'Fetching PDF...');

  try {
    updateUploadProgress(30, 'Compressing...');

    const result = await chrome.runtime.sendMessage({
      action: 'uploadPdf',
      workId: workId,
      pdfUrl: tab.url,
    });

    if (result.error) {
      throw new Error(result.error);
    }

    updateUploadProgress(100, 'Upload complete!');
    elements.uploadStatus.classList.add('upload-success');

    // Disable the button after successful upload
    elements.uploadPdfBtn.querySelector('.label').textContent = 'PDF Uploaded';
    state.canUploadPdf = false;

    // Show compression info if significant
    if (result.compressionRatio && result.compressionRatio < 0.9) {
      const savedPercent = Math.round((1 - result.compressionRatio) * 100);
      elements.uploadStatus.textContent = `Uploaded! (${savedPercent}% smaller)`;
    }
  } catch (error) {
    console.error('PDF upload failed:', error);
    elements.uploadStatus.textContent = error.message || 'Upload failed';
    elements.uploadStatus.classList.add('upload-error');
    elements.uploadPdfBtn.disabled = false;
  } finally {
    state.uploadInProgress = false;
  }
}

/**
 * Update upload progress display
 */
function updateUploadProgress(percent, status) {
  elements.progressFill.style.width = `${percent}%`;
  elements.uploadStatus.textContent = status;
}

// Event listeners
elements.loginBtn.addEventListener('click', handleLogin);
elements.retryBtn.addEventListener('click', handleRetry);
elements.hotBtn.addEventListener('click', handleHotClick);
elements.projectSelect.addEventListener('change', handleProjectChange);
elements.saveProjectBtn.addEventListener('click', handleSaveToProject);

// PDF upload event listener
if (elements.uploadPdfBtn) {
  elements.uploadPdfBtn.addEventListener('click', handlePdfUpload);
}

// Search event listeners
if (elements.searchBtn) {
  elements.searchBtn.addEventListener('click', handleSearch);
}
if (elements.searchInput) {
  elements.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  });
}

// Initialize on load
init();
