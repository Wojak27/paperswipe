// Popup UI logic

import { lookupPaper, lookupByDoi, getShortId, formatAuthors, searchOpenAlex } from '../lib/openalex.js';
import { CONFIG } from '../lib/config.js';
import { generateBibTeX, generateRIS } from '../lib/citation-export.js';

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
  paperDetails: document.getElementById('paper-details'),
  currentStatus: document.getElementById('current-status'),
  statusText: document.getElementById('status-text'),
  hotBtn: document.getElementById('hot-btn'),
  bookmarkBtn: document.getElementById('bookmark-btn'),
  citationExport: document.getElementById('citation-export'),
  copyBibtexBtn: document.getElementById('copy-bibtex-btn'),
  copyRisBtn: document.getElementById('copy-ris-btn'),
  newProjectBtn: document.getElementById('new-project-btn'),
  newProjectForm: document.getElementById('new-project-form'),
  newProjectName: document.getElementById('new-project-name'),
  createProjectBtn: document.getElementById('create-project-btn'),
  projectList: document.getElementById('project-list'),
  quotaInfo: document.getElementById('quota-info'),
  quotaText: document.getElementById('quota-text'),
  errorMessage: document.getElementById('error-message'),
  searchInput: document.getElementById('search-input'),
  searchBtn: document.getElementById('search-btn'),
  searchResults: document.getElementById('search-results'),
  settingsToggle: document.getElementById('settings-toggle'),
  settingsPanel: document.getElementById('settings-panel'),
  autosaveEnabled: document.getElementById('autosave-enabled'),
  autosaveOptions: document.getElementById('autosave-options'),
  autosaveProjectSelect: document.getElementById('autosave-project-select'),
  pdfUploadSection: document.getElementById('pdf-upload-section'),
  uploadPdfBtn: document.getElementById('upload-pdf-btn'),
  uploadProgress: document.getElementById('upload-progress'),
  progressFill: document.getElementById('progress-fill'),
  uploadStatus: document.getElementById('upload-status'),
};

/**
 * Try to extract paper info directly from a PDF URL (no DOM needed).
 * This runs in the popup when the content script can't access the PDF page.
 * Checks for DOIs, arXiv IDs, and known filename patterns.
 */
function detectPaperFromPdfUrl(url) {
  if (!url) return null;

  // 1. arXiv PDF URLs: arxiv.org/pdf/2301.12345 or arxiv.org/pdf/2301.12345v2.pdf
  const arxivMatch = url.match(/arxiv\.org\/pdf\/(\d{4}\.\d{4,5}(?:v\d+)?)/i);
  if (arxivMatch) {
    return { type: 'arxiv', id: arxivMatch[1], source: 'pdf_url' };
  }

  // 2. bioRxiv/medRxiv PDF URLs
  const biorxivMatch = url.match(/(bio|med)rxiv\.org\/content\/.+?\/(\d{4}\.\d{2}\.\d{2}\.\d+)/i);
  if (biorxivMatch) {
    return { type: 'doi', id: `10.1101/${biorxivMatch[2]}`, source: 'pdf_url' };
  }

  // 3. DOI embedded in URL path (common for publishers)
  const doiMatch = url.match(/\/(10\.\d{4,}\/[^\s?#/]+(?:\/[^\s?#/]+)*)/);
  if (doiMatch) {
    return { type: 'doi', id: doiMatch[1], source: 'pdf_url' };
  }

  // 4. Known conference filename patterns (CVF, NeurIPS, etc.)
  // CVF: .../papers/Author_Title_Words_CONF_YEAR_paper.pdf
  const cvfMatch = url.match(/\/papers\/(.+?)_(?:CVPR|ICCV|ECCV|WACV)_\d{4}_paper\.pdf/i);
  if (cvfMatch) {
    const parts = cvfMatch[1].split('_');
    const title = parts.slice(1).join(' '); // skip author last name
    if (title && title.length > 5) {
      return { type: 'title_search', id: title, source: 'pdf_url', metadata: { title } };
    }
  }

  // 5. IEEE Xplore PDF URLs: ieeexplore.ieee.org/ielx7/{pub}/{issue}/{article}.pdf
  const ieeeMatch = url.match(/ieeexplore\.ieee\.org\/.*?\/(\d{7,})\.pdf/i);
  if (ieeeMatch) {
    const articleNumber = ieeeMatch[1].replace(/^0+/, ''); // strip leading zeros
    return { type: 'ieee_article', id: articleNumber, source: 'pdf_url' };
  }

  // 6. Generic: extract a meaningful title from the PDF filename
  try {
    const pathname = new URL(url).pathname;
    const filename = pathname.split('/').pop()?.replace(/\.pdf$/i, '');
    if (filename && filename.length > 10) {
      // Convert common separators to spaces
      const cleaned = filename
        .replace(/[-_]+/g, ' ')
        .replace(/\b\d{4}\b/g, '')       // remove standalone years
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (cleaned.length > 10 && cleaned.length < 300) {
        return { type: 'title_search', id: cleaned, source: 'pdf_url', metadata: { title: cleaned } };
      }
    }
  } catch { /* invalid URL */ }

  return null;
}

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

    // Get paper info from current tab (even if not authenticated)
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Check if we're on a PDF page
    const pdfCheck = await chrome.runtime.sendMessage({
      action: 'isPdfUrl',
      url: tab.url,
    });
    state.isOnPdfPage = pdfCheck?.isPdf || false;

    // Try background pre-fetched cache first (instant if available)
    try {
      const cached = await chrome.runtime.sendMessage({
        action: 'getCachedPaper',
        tabId: tab.id,
      });
      if (cached?.hit) {
        console.log('[Paperswipe] Using pre-fetched cache');
        state.paperInfo = cached.paperInfo;
        state.openalexData = cached.openalexData;
      }
    } catch (e) {
      console.log('[Paperswipe] Cache lookup failed, will detect fresh:', e.message);
    }

    // If no cache hit, fall back to content script detection
    if (!state.paperInfo) {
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
    }

    // If content script returned nothing, try URL-based detection for PDFs
    if (!state.paperInfo && tab.url) {
      const isPdf = tab.url.match(/\.pdf(\?|#|$)/i) || state.isOnPdfPage;
      if (isPdf) {
        console.log('[Paperswipe] PDF page detected, trying URL-based detection');
        state.paperInfo = detectPaperFromPdfUrl(tab.url);
        console.log('[Paperswipe] PDF URL detection result:', state.paperInfo);
      }
    }

    if (!state.paperInfo) {
      // No paper found: show login screen if not authenticated, otherwise search UI
      if (!state.authenticated) {
        showState('notLoggedIn');
      } else {
        showState('noPaper');
        await loadProjects();
      }
      return;
    }

    // IEEE article: fetch the document page to resolve DOI, then look up normally
    // (skip if cache already resolved this)
    if ((state.paperInfo.type === 'ieee_article' || state.paperInfo.type === 'ieee_arnumber') && !state.openalexData) {
      try {
        const docUrl = `https://ieeexplore.ieee.org/document/${state.paperInfo.id}`;
        const res = await fetch(docUrl);
        if (res.ok) {
          const html = await res.text();
          const doiMatch = html.match(/<meta\s+name="citation_doi"\s+content="([^"]+)"/i)
            || html.match(/"doi":"(10\.[^"]+)"/);
          if (doiMatch) {
            const doi = doiMatch[1].replace(/^https?:\/\/doi\.org\//, '');
            if (doi.startsWith('10.')) {
              state.paperInfo = { type: 'doi', id: doi, source: 'ieee', url: docUrl };
            }
          }
          if (state.paperInfo.type === 'ieee_article' || state.paperInfo.type === 'ieee_arnumber') {
            // DOI not found, try title
            const titleMatch = html.match(/<meta\s+name="citation_title"\s+content="([^"]+)"/i);
            if (titleMatch && titleMatch[1].length > 10) {
              state.paperInfo = { type: 'title_search', id: titleMatch[1], source: 'ieee', url: docUrl, metadata: { title: titleMatch[1] } };
            }
          }
        }
      } catch (e) {
        console.error('[Paperswipe] IEEE document page fetch failed:', e);
      }
    }

    // Title-only detection: show search results for user to confirm
    if (state.paperInfo.type === 'title_search') {
      console.log('[Paperswipe] Title-only detection, showing results for confirmation');
      if (!state.authenticated) {
        showState('notLoggedIn');
        return;
      }
      const results = await searchOpenAlex(state.paperInfo.id);
      if (results.length > 0) {
        showState('noPaper');
        elements.searchInput.value = state.paperInfo.id;
        displaySearchResults(results);
        elements.searchResults.classList.remove('hidden');
        await loadProjects();
        return;
      }
      showState('noPaper');
      elements.searchInput.value = state.paperInfo.id;
      await loadProjects();
      return;
    }

    // Look up paper in OpenAlex (skip if already have pre-fetched data)
    if (!state.openalexData) {
      console.log('[Paperswipe] Looking up paper:', state.paperInfo);
      state.openalexData = await lookupPaper(state.paperInfo);
    }
    console.log('[Paperswipe] OpenAlex result:', state.openalexData);

    if (!state.openalexData) {
      // Paper not found in OpenAlex, use page metadata
      console.log('[Paperswipe] Using page metadata:', state.paperInfo?.metadata);
      displayPaperFromMetadata();
    } else {
      console.log('[Paperswipe] Using OpenAlex data, title:', state.openalexData.title);
      displayPaperFromOpenAlex();
    }

    if (state.authenticated) {
      // Load projects and current status in parallel
      await Promise.all([loadProjects(), loadInteractionStatus(), loadQuota()]);
      // Check if we're on a PDF page and can upload
      await checkPdfUploadEligibility();
    } else {
      // Not authenticated: show paper but disable actions, show sign-in banner
      const actionsEl = document.querySelector('.actions');
      if (actionsEl) actionsEl.classList.add('disabled-actions');
      const banner = document.getElementById('sign-in-banner');
      if (banner) banner.classList.remove('hidden');
    }

    showState('paperFound');
  } catch (error) {
    console.error('Initialization error:', error);
    elements.errorMessage.textContent = error.message;
    showState('error');
  }
}

/**
 * Create a tag element for paper details
 */
function createTag(text, className, svgIcon) {
  const tag = document.createElement('span');
  tag.className = `paper-tag ${className}`;
  if (svgIcon) tag.innerHTML = svgIcon + ' ';
  tag.appendChild(document.createTextNode(text));
  return tag;
}

/**
 * Render paper detail tags into the details container
 */
function renderPaperDetails(tags) {
  elements.paperDetails.innerHTML = '';
  tags.forEach(t => elements.paperDetails.appendChild(t));
}

/**
 * Display paper info from page metadata (fallback)
 */
function displayPaperFromMetadata() {
  const meta = state.paperInfo?.metadata || {};
  elements.paperTitle.textContent = meta.title || 'Unknown title';
  elements.paperAuthors.textContent = meta.authors?.join(', ') || 'Unknown authors';

  const tags = [];
  if (state.paperInfo?.source) {
    tags.push(createTag(state.paperInfo.source, 'tag-venue'));
  }
  if (meta.publicationDate) {
    tags.push(createTag(meta.publicationDate.slice(0, 4), 'tag-year'));
  }
  renderPaperDetails(tags);
}

/**
 * Display paper info from OpenAlex data
 */
function displayPaperFromOpenAlex() {
  const work = state.openalexData;
  const meta = state.paperInfo?.metadata || {};

  // Title
  elements.paperTitle.textContent = work.title || meta.title || 'Unknown title';

  // Authors
  const authors = formatAuthors(work.authorships);
  if (authors === 'Unknown authors' && meta.authors?.length > 0) {
    elements.paperAuthors.textContent = meta.authors.join(', ');
  } else {
    elements.paperAuthors.textContent = authors;
  }

  // Build detail tags
  const tags = [];

  // Venue / source — prefer journal over repository
  const primaryVenue = work.primary_location?.source?.display_name
    || work.host_venue?.display_name;
  const locations = work.locations || [];
  const journalLoc = locations.find(l => l.source?.type === 'journal' && l.source?.display_name);
  const venue = journalLoc?.source?.display_name || primaryVenue;
  if (venue) {
    const svgJournal = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
    tags.push(createTag(venue, 'tag-venue', svgJournal));
  }

  // Year
  if (work.publication_year) {
    tags.push(createTag(String(work.publication_year), 'tag-year'));
  }

  // Paper type (only if not a generic "article")
  const typeLabels = {
    'journal-article': null, // skip, it's the default
    'proceedings-article': 'Conference',
    'posted-content': 'Preprint',
    'book-chapter': 'Book Chapter',
    'book': 'Book',
    'dissertation': 'Thesis',
    'dataset': 'Dataset',
    'report': 'Report',
    'review': 'Review',
    'editorial': 'Editorial',
    'letter': 'Letter',
    'erratum': 'Erratum',
  };
  const typeLabel = typeLabels[work.type];
  if (typeLabel) {
    tags.push(createTag(typeLabel, 'tag-type'));
  }

  // Citations
  if (work.cited_by_count > 0) {
    const svgCite = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V21z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 5v3z"/></svg>';
    const count = work.cited_by_count >= 1000
      ? `${(work.cited_by_count / 1000).toFixed(1)}k`
      : String(work.cited_by_count);
    tags.push(createTag(`${count} cited`, 'tag-citations', svgCite));
  }

  // Open access
  if (work.open_access?.is_oa) {
    const svgOA = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';
    const oaLabel = work.open_access.oa_status === 'gold' ? 'Fully Open Access'
      : work.open_access.oa_status === 'green' ? 'Open Access (Repository)'
      : work.open_access.oa_status === 'hybrid' ? 'Open Access (Hybrid)'
      : work.open_access.oa_status === 'bronze' ? 'Free to Read'
      : 'Open Access';
    tags.push(createTag(oaLabel, 'tag-oa', svgOA));
  }

  // Version info — check if current page is a preprint but a published version exists
  const hasJournal = locations.some(l =>
    l.source?.type === 'journal' && l.source?.display_name
  );
  const hasRepository = locations.some(l =>
    l.source?.type === 'repository'
    || l.source?.display_name?.toLowerCase().includes('arxiv')
  );
  if (hasJournal && hasRepository && state.paperInfo?.source) {
    const src = state.paperInfo.source.toLowerCase();
    if (['arxiv', 'biorxiv', 'medrxiv', 'ssrn'].includes(src)) {
      const journalLoc = locations.find(l => l.source?.type === 'journal');
      const journalName = journalLoc?.source?.display_name;
      if (journalName && journalName !== venue) {
        const svgLink = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
        tags.push(createTag(`Also in ${journalName}`, 'tag-version', svgLink));
      }
    }
  }

  // Volume / issue / pages
  const biblio = work.biblio;
  if (biblio) {
    const parts = [];
    if (biblio.volume) parts.push(`Vol. ${biblio.volume}`);
    if (biblio.issue) parts.push(`No. ${biblio.issue}`);
    if (biblio.first_page) {
      parts.push(biblio.last_page && biblio.last_page !== biblio.first_page
        ? `pp. ${biblio.first_page}–${biblio.last_page}`
        : `p. ${biblio.first_page}`);
    }
    if (parts.length > 0) {
      tags.push(createTag(parts.join(', '), 'tag-year'));
    }
  }

  renderPaperDetails(tags);

  // Show citation export buttons
  if (elements.citationExport) {
    elements.citationExport.classList.remove('hidden');
  }
}

/**
 * Load user's projects and paper-project membership
 */
async function loadProjects() {
  try {
    const result = await chrome.runtime.sendMessage({ action: 'getProjects' });

    if (result.error) {
      console.error('Projects API error:', result.error);
      state.projects = [];
      renderProjectList([]);
      return;
    }

    state.projects = result.projects || [];

    // Get which projects contain this paper
    let activeProjectIds = [];
    const paperId = getPaperId();
    if (paperId) {
      try {
        const statusResult = await chrome.runtime.sendMessage({
          action: 'getPaperProjectStatus',
          paperId,
        });
        const paperEntry = statusResult?.paperMap?.[paperId];
        activeProjectIds = paperEntry?.projects?.map(p => p.id) || [];
      } catch (err) {
        console.error('Failed to fetch paper project status:', err);
      }
    }

    // Get last-used project
    const stored = await chrome.storage.local.get('lastUsedProjectId');
    renderProjectList(activeProjectIds, stored.lastUsedProjectId);
  } catch (error) {
    console.error('Failed to load projects:', error);
    state.projects = [];
    renderProjectList([]);
  }
}

/**
 * Render the toggleable project list
 */
function renderProjectList(activeProjectIds, lastUsedId) {
  const container = elements.projectList;
  if (!container) return;

  if (state.projects.length === 0) {
    container.innerHTML = '<div class="project-empty">No projects yet</div>';
    return;
  }

  // Sort: default first, last-used second, then alphabetical
  const sorted = [...state.projects].sort((a, b) => {
    if (a.is_default) return -1;
    if (b.is_default) return 1;
    if (a.id === lastUsedId) return -1;
    if (b.id === lastUsedId) return 1;
    return a.name.localeCompare(b.name);
  });

  container.innerHTML = sorted.map(project => {
    const isActive = activeProjectIds.includes(project.id);
    return `
      <div class="project-row ${isActive ? 'active' : ''}" data-project-id="${project.id}">
        <span class="project-check">${isActive ? '✓' : ''}</span>
        <span class="project-name">${escapeHtml(project.name)}${project.is_default ? ' (default)' : ''}</span>
        <span class="project-action">${isActive ? '−' : '+'}</span>
      </div>
    `;
  }).join('');

  // Add click handlers
  container.querySelectorAll('.project-row').forEach(row => {
    row.addEventListener('click', () => toggleProjectMembership(row));
  });
}

/**
 * Toggle paper membership in a project
 */
async function toggleProjectMembership(row) {
  const projectId = row.dataset.projectId;
  const isActive = row.classList.contains('active');
  const paperId = getPaperId();
  if (!paperId || !projectId) return;

  row.classList.add('toggling');

  try {
    if (isActive) {
      await chrome.runtime.sendMessage({
        action: 'removeFromProject',
        projectId,
        paperId,
      });
      row.classList.remove('active');
      row.querySelector('.project-check').textContent = '';
      row.querySelector('.project-action').textContent = '+';
    } else {
      await chrome.runtime.sendMessage({
        action: 'addToProject',
        projectId,
        paperId,
        paper: state.openalexData,
      });
      row.classList.add('active');
      row.querySelector('.project-check').textContent = '✓';
      row.querySelector('.project-action').textContent = '−';

      // Auto-upload PDF if on a PDF page
      await tryAutoUploadPdf();

      // Remember last-used project
      await chrome.storage.local.set({ lastUsedProjectId: projectId });
    }
  } catch (error) {
    console.error('Failed to toggle project:', error);
  } finally {
    row.classList.remove('toggling');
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
    const actionLabel = state.currentAction === 'hot' ? 'In Review' : 'Bookmarked';
    elements.statusText.textContent = `✓ ${actionLabel}`;

    // Update hot button
    if (state.currentAction === 'hot') {
      elements.hotBtn.classList.add('saved');
      elements.hotBtn.querySelector('.label').textContent = 'Remove';
    } else {
      elements.hotBtn.classList.remove('saved');
      elements.hotBtn.querySelector('.label').textContent = 'Review';
    }

    // Update bookmark button
    if (state.currentAction === 'bookmark') {
      elements.bookmarkBtn.classList.add('saved');
      elements.bookmarkBtn.querySelector('.label').textContent = 'Unbookmark';
    } else {
      elements.bookmarkBtn.classList.remove('saved');
      elements.bookmarkBtn.querySelector('.label').textContent = 'Bookmark';
    }
  } else {
    elements.currentStatus.classList.add('hidden');
    elements.hotBtn.classList.remove('saved');
    elements.hotBtn.querySelector('.label').textContent = 'Review';
    elements.bookmarkBtn.classList.remove('saved');
    elements.bookmarkBtn.querySelector('.label').textContent = 'Bookmark';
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
 * Handle bookmark button click
 */
async function handleBookmarkClick() {
  const paperId = getPaperId();
  if (!paperId) return;

  elements.bookmarkBtn.classList.add('loading');
  elements.bookmarkBtn.disabled = true;

  try {
    if (state.currentAction === 'bookmark') {
      await chrome.runtime.sendMessage({
        action: 'removeInteraction',
        paperId,
      });
      state.currentAction = null;
    } else {
      await chrome.runtime.sendMessage({
        action: 'saveInteraction',
        paperId,
        interactionAction: 'bookmark',
        paper: state.openalexData,
      });
      state.currentAction = 'bookmark';

      await tryAutoUploadPdf();
    }
    updateStatusDisplay();
    await loadQuota();
  } catch (error) {
    console.error('Failed to bookmark:', error);
    alert(error.message);
  } finally {
    elements.bookmarkBtn.classList.remove('loading');
    elements.bookmarkBtn.disabled = false;
  }
}

/**
 * Show brief copy feedback on a button
 */
function showCopyFeedback(button, message) {
  const label = button.querySelector('.label');
  const originalText = label.textContent;
  label.textContent = message;
  button.classList.add('success');
  setTimeout(() => {
    label.textContent = originalText;
    button.classList.remove('success');
  }, 1500);
}

/**
 * Handle inline project creation
 */
async function handleCreateProject() {
  const name = elements.newProjectName.value.trim();
  if (!name) return;

  elements.createProjectBtn.disabled = true;

  try {
    const result = await chrome.runtime.sendMessage({
      action: 'createProject',
      name,
    });

    if (result.project) {
      state.projects.push(result.project);
      elements.newProjectName.value = '';
      elements.newProjectForm.classList.add('hidden');
      // Re-render project list
      await loadProjects();
    }
  } catch (error) {
    console.error('Failed to create project:', error);
  } finally {
    elements.createProjectBtn.disabled = false;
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
document.getElementById('banner-login-btn')?.addEventListener('click', handleLogin);
elements.retryBtn.addEventListener('click', handleRetry);
elements.hotBtn.addEventListener('click', handleHotClick);
elements.bookmarkBtn.addEventListener('click', handleBookmarkClick);

// Citation export handlers
if (elements.copyBibtexBtn) {
  elements.copyBibtexBtn.addEventListener('click', async () => {
    if (!state.openalexData) return;
    const bibtex = generateBibTeX(state.openalexData);
    await navigator.clipboard.writeText(bibtex);
    showCopyFeedback(elements.copyBibtexBtn, 'Copied!');
  });
}
if (elements.copyRisBtn) {
  elements.copyRisBtn.addEventListener('click', async () => {
    if (!state.openalexData) return;
    const ris = generateRIS(state.openalexData);
    await navigator.clipboard.writeText(ris);
    showCopyFeedback(elements.copyRisBtn, 'Copied!');
  });
}

// Project creation
elements.newProjectBtn.addEventListener('click', () => {
  elements.newProjectForm.classList.toggle('hidden');
  if (!elements.newProjectForm.classList.contains('hidden')) {
    elements.newProjectName.focus();
  }
});
elements.createProjectBtn.addEventListener('click', handleCreateProject);
elements.newProjectName.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleCreateProject();
});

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

// ── Auto-save settings ──

async function loadAutoSaveSettings() {
  try {
    const settings = await chrome.runtime.sendMessage({ action: 'getAutoSaveSettings' });
    elements.autosaveEnabled.checked = settings.enabled || false;
    elements.autosaveOptions.classList.toggle('hidden', !settings.enabled);

    // Set target radio
    const targetRadio = document.querySelector(`input[name="autosave-target"][value="${settings.target || 'hot'}"]`);
    if (targetRadio) targetRadio.checked = true;

    // Show project dropdown if target is project
    elements.autosaveProjectSelect.classList.toggle('hidden', settings.target !== 'project');

    // Populate project dropdown
    if (state.projects.length > 0) {
      populateAutoSaveProjectSelect(settings.projectId);
    }
  } catch (error) {
    console.error('Failed to load auto-save settings:', error);
  }
}

function populateAutoSaveProjectSelect(selectedId) {
  elements.autosaveProjectSelect.innerHTML = '<option value="">Select project...</option>';
  state.projects.forEach(project => {
    const option = document.createElement('option');
    option.value = project.id;
    option.textContent = project.name + (project.is_default ? ' (default)' : '');
    if (project.id === selectedId) option.selected = true;
    elements.autosaveProjectSelect.appendChild(option);
  });
}

async function saveAutoSaveSettings() {
  const enabled = elements.autosaveEnabled.checked;
  const targetRadio = document.querySelector('input[name="autosave-target"]:checked');
  const target = targetRadio?.value || 'hot';
  const projectId = elements.autosaveProjectSelect.value || null;
  const selectedProject = state.projects.find(p => p.id === projectId);

  await chrome.runtime.sendMessage({
    action: 'setAutoSaveSettings',
    settings: {
      enabled,
      target,
      projectId,
      projectName: selectedProject?.name || null,
    },
  });
}

// Settings toggle
elements.settingsToggle.addEventListener('click', () => {
  elements.settingsPanel.classList.toggle('hidden');
  if (!elements.settingsPanel.classList.contains('hidden')) {
    loadAutoSaveSettings();
  }
});

// Auto-save enabled toggle
elements.autosaveEnabled.addEventListener('change', () => {
  elements.autosaveOptions.classList.toggle('hidden', !elements.autosaveEnabled.checked);
  saveAutoSaveSettings();
});

// Target radio change
document.querySelectorAll('input[name="autosave-target"]').forEach(radio => {
  radio.addEventListener('change', () => {
    const isProject = radio.value === 'project';
    elements.autosaveProjectSelect.classList.toggle('hidden', !isProject);
    if (isProject && state.projects.length > 0) {
      populateAutoSaveProjectSelect(null);
    }
    saveAutoSaveSettings();
  });
});

// Project dropdown change
elements.autosaveProjectSelect.addEventListener('change', () => {
  saveAutoSaveSettings();
});

// Initialize on load
init();
