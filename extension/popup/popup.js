// Popup UI logic

import { lookupPaper, lookupByDoi, getShortId, formatAuthors, searchOpenAlex } from '../lib/openalex.js';
import { CONFIG } from '../lib/config.js';
import { generateBibTeX, generateRIS, generateZoteroPayload } from '../lib/citation-export.js';
import { shortenVenueName } from '../lib/venue-names.js';

// State
let state = {
  paperInfo: null,
  openalexData: null,
  otherVersions: null,
  s2Data: null,
  s2Tried: false,
  s2RateLimited: false,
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
  noPaper: document.getElementById('no-paper'),
  paperFound: document.getElementById('paper-found'),
  error: document.getElementById('error'),
  retryBtn: document.getElementById('retry-btn'),
  paperTitle: document.getElementById('paper-title'),
  paperAuthors: document.getElementById('paper-authors'),
  paperDetails: document.getElementById('paper-details'),
  currentStatus: document.getElementById('current-status'),
  statusText: document.getElementById('status-text'),
  hotBtn: document.getElementById('hot-btn'),
  bookmarkBtn: document.getElementById('bookmark-btn'),
  paperVersions: document.getElementById('paper-versions'),
  citationExport: document.getElementById('citation-export'),
  copyBibtexBtn: document.getElementById('copy-bibtex-btn'),
  copyRisBtn: document.getElementById('copy-ris-btn'),
  zoteroSave: document.getElementById('zotero-save'),
  librarySelect: document.getElementById('library-select'),
  librarySaveBtn: document.getElementById('library-save-btn'),
  localSaveMessage: document.getElementById('local-save-message'),
  localSaveMessageText: document.getElementById('local-save-message-text'),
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
 * Derive the direct PDF URL from a page URL.
 * For known sites (arXiv, bioRxiv, etc.) converts abstract pages to PDF links.
 * If already a PDF URL or unknown site, returns as-is.
 */
function derivePdfUrl(url) {
  if (!url) return null;
  // Already a PDF URL
  if (/\.pdf($|\?|#)/i.test(url)) return url;
  // arXiv: /abs/2301.12345 → /pdf/2301.12345
  const arxiv = url.match(/arxiv\.org\/abs\/(\d{4}\.\d{4,5}(?:v\d+)?)/i);
  if (arxiv) return `https://arxiv.org/pdf/${arxiv[1]}`;
  // bioRxiv/medRxiv: abstract page → .full.pdf
  const biorxiv = url.match(/(https?:\/\/(?:www\.)?(?:bio|med)rxiv\.org\/content\/[^?#]+)/i);
  if (biorxiv) return `${biorxiv[1].replace(/\.full$/, '')}.full.pdf`;
  // For other URLs, return as-is — Zotero will handle it
  return url;
}

/**
 * Download a PDF and upload it to Zotero via the saveAttachment endpoint.
 * Mirrors the Zotero Connector's two-step flow: fetch binary, then POST it.
 */
async function uploadPdfToZotero(pdfUrl, sessionID) {
  const response = await fetch(pdfUrl);
  if (!response.ok) {
    console.warn('[Paperswipe] Failed to fetch PDF for Zotero:', response.status, pdfUrl);
    return;
  }
  const pdfData = await response.arrayBuffer();

  const metadata = JSON.stringify({
    url: pdfUrl,
    contentType: 'application/pdf',
    title: 'Full Text PDF',
  });

  const attachRes = await fetch(`http://127.0.0.1:23119/connector/saveAttachment?sessionID=${sessionID}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/pdf',
      'X-Metadata': metadata,
    },
    body: pdfData,
  });

  if (!attachRes.ok) {
    console.warn('[Paperswipe] Zotero saveAttachment failed:', attachRes.status);
  }
}

/**
 * Show a specific state and hide others
 */
function showState(stateName) {
  // Always hide sign-in banner on state change (shown explicitly when needed)
  const banner = document.getElementById('sign-in-banner');
  if (banner) banner.classList.add('hidden');

  ['loading', 'noPaper', 'paperFound', 'error'].forEach((name) => {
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
        state.otherVersions = cached.otherVersions || null;
        state.s2Data = cached.s2Data || null;
        state.s2Tried = cached.s2Tried || false;
        state.s2RateLimited = cached.s2RateLimited || false;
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
      // No paper found: show search UI + sign-in banner if not authenticated
      showState('noPaper');
      if (!state.authenticated) {
        const banner = document.getElementById('sign-in-banner');
        if (banner) banner.classList.remove('hidden');
      } else {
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

    // Title-only detection: auto-resolve if cache hit, otherwise show search
    if (state.paperInfo.type === 'title_search') {
      console.log('[Paperswipe] Title-only detection');
      // If the service worker already resolved this to OpenAlex data, use it
      if (state.openalexData) {
        console.log('[Paperswipe] Cache resolved title_search, displaying directly');
        // Fall through to normal display below
      } else {
        // No pre-resolved data — show search results for user to confirm
        showState('noPaper');
        elements.searchInput.value = state.paperInfo.id;
        if (!state.authenticated) {
          const banner = document.getElementById('sign-in-banner');
          if (banner) banner.classList.remove('hidden');
        } else {
          const results = await searchOpenAlex(`"${state.paperInfo.id}"`);
          if (results.length > 0) {
            displaySearchResults(results);
            elements.searchResults.classList.remove('hidden');
          }
          await loadProjects();
        }
        return;
      }
    }

    // Look up paper in OpenAlex (skip if already have pre-fetched data)
    if (!state.openalexData) {
      console.log('[Paperswipe] Looking up paper:', state.paperInfo);
      state.openalexData = await lookupPaper(state.paperInfo);
    }
    // Fetch S2 data via service worker if never tried (avoid duplicate calls on rate limit)
    if (!state.s2Data && !state.s2Tried) {
      try {
        const s2Result = await chrome.runtime.sendMessage({
          action: 'fetchS2Data',
          paperInfo: state.paperInfo,
          doi: state.openalexData?.doi || null,
          title: state.openalexData?.title || null,
          tabId: tab?.id,
        });
        state.s2Data = s2Result?.s2Data || null;
        state.s2RateLimited = s2Result?.rateLimited || false;
        state.s2Tried = true;
      } catch (e) {
        console.warn('[Paperswipe] S2 fetch via service worker failed:', e);
      }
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

    showState('paperFound');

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
 * Render authors with "show all" toggle if more than 3
 */
function renderAuthors(authorships, fallbackAuthors) {
  const container = elements.paperAuthors;
  container.innerHTML = '';

  let names = (authorships || []).map(a => a.author?.display_name).filter(Boolean);
  if (names.length === 0 && fallbackAuthors?.length > 0) {
    names = fallbackAuthors;
  }
  if (names.length === 0) {
    container.textContent = 'Unknown authors';
    return;
  }

  const MAX_SHOWN = 3;
  if (names.length <= MAX_SHOWN) {
    container.textContent = names.join(', ');
    return;
  }

  const shortText = names.slice(0, MAX_SHOWN).join(', ');
  const fullText = names.join(', ');

  const textSpan = document.createElement('span');
  textSpan.textContent = shortText + ' ';

  const toggleBtn = document.createElement('button');
  toggleBtn.className = 'authors-toggle';
  toggleBtn.textContent = `+${names.length - MAX_SHOWN} more`;
  let expanded = false;

  toggleBtn.addEventListener('click', () => {
    expanded = !expanded;
    if (expanded) {
      textSpan.textContent = fullText + ' ';
      toggleBtn.textContent = 'show less';
    } else {
      textSpan.textContent = shortText + ' ';
      toggleBtn.textContent = `+${names.length - MAX_SHOWN} more`;
    }
  });

  container.appendChild(textSpan);
  container.appendChild(toggleBtn);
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
    tags.push(createTag(shortenVenueName(state.paperInfo.source), 'tag-venue'));
  }
  if (meta.publicationDate) {
    tags.push(createTag(meta.publicationDate.slice(0, 4), 'tag-year'));
  }
  renderPaperDetails(tags);
}

/**
 * Build detail tags and render paper metadata
 */
function buildAndRenderTags(work, publishedVersion, allOtherVersions) {
  const enriched = publishedVersion || work;
  // Merge locations from the current work and ALL other versions
  let combinedLocs = [...(work.locations || [])];
  if (allOtherVersions) {
    for (const v of allOtherVersions) {
      combinedLocs.push(...(v.locations || []));
    }
  } else if (publishedVersion) {
    combinedLocs.push(...(publishedVersion.locations || []));
  }
  const allLocations = mergeLocations(combinedLocs, []);
  const tags = [];

  // Venue / source — prefer Semantic Scholar, fall back to OpenAlex when S2 has no data
  const s2 = state.s2Data;
  const usingOaFallback = !s2;
  let venueTag = null;
  if (s2) {
    const s2VenueRaw = s2.venueShort || s2.venue;
    const s2VenueFull = s2.venue;
    const s2Venue = s2VenueRaw ? shortenVenueName(s2VenueRaw) : null;
    if (s2Venue && s2Venue.length > 1) {
      const svgJournal = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
      const pubYear = enriched.publication_year || work.publication_year;
      const displayVenue = (pubYear && !s2Venue.includes(String(pubYear)))
        ? `${s2Venue} ${pubYear}`
        : s2Venue;
      venueTag = createTag(displayVenue, 'tag-venue', svgJournal);
      if (s2VenueFull && displayVenue !== s2VenueFull) venueTag.title = s2VenueFull;
    }
  } else if (usingOaFallback) {
    // OpenAlex fallback for venue
    const oaVenueRaw = enriched.primary_location?.source?.display_name
      || work.primary_location?.source?.display_name;
    if (oaVenueRaw) {
      const svgJournal = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
      const oaVenue = shortenVenueName(oaVenueRaw);
      const pubYear = enriched.publication_year || work.publication_year;
      const displayVenue = (pubYear && !oaVenue.includes(String(pubYear)))
        ? `${oaVenue} ${pubYear}`
        : oaVenue;
      venueTag = createTag(displayVenue, 'tag-venue', svgJournal);
      if (oaVenueRaw !== displayVenue) venueTag.title = oaVenueRaw;
    }
  }
  if (venueTag) tags.push(venueTag);
  const displayedVenue = venueTag?.textContent;

  // Year — prefer published version year
  const year = enriched.publication_year || work.publication_year;
  if (year) {
    tags.push(createTag(String(year), 'tag-year'));
  }

  // Paper type — skip if venue already shown for conference/journal types
  const typeLabels = {
    'journal-article': null,
    'proceedings-article': 'Conference Paper',
    'article': null,
    'posted-content': 'Preprint',
    'preprint': 'Preprint',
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
  const displayType = publishedVersion ? enriched.type : work.type;
  const typeLabel = typeLabels[displayType];
  // Don't show "Conference Paper" if venue is already displayed
  if (typeLabel && !(displayedVenue && typeLabel === 'Conference Paper')) {
    tags.push(createTag(typeLabel, 'tag-type'));
  }

  // Citations — prefer Semantic Scholar, fall back to OpenAlex when S2 has no data
  const citations = s2 ? (s2.citationCount || 0)
    : usingOaFallback ? (enriched.cited_by_count || work.cited_by_count || 0)
    : 0;
  if (citations > 0) {
    const svgCite = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V21z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 5v3z"/></svg>';
    const count = citations >= 1000
      ? `${(citations / 1000).toFixed(1)}k`
      : String(citations);
    tags.push(createTag(`${count} cited`, 'tag-citations', svgCite));
  }

  // Open access
  const oa = work.open_access || enriched.open_access;
  if (oa?.is_oa) {
    const svgOA = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';
    const oaLabel = oa.oa_status === 'gold' ? 'Fully Open Access'
      : oa.oa_status === 'green' ? 'Open Access (Repository)'
      : oa.oa_status === 'hybrid' ? 'Open Access (Hybrid)'
      : oa.oa_status === 'bronze' ? 'Free to Read'
      : 'Open Access';
    tags.push(createTag(oaLabel, 'tag-oa', svgOA));
  }

  // Volume / issue / pages — prefer published version biblio
  const biblio = enriched.biblio || work.biblio;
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

  // Show rate-limit notice only when S2 was actually rate-limited
  if (state.s2RateLimited) {
    const notice = document.createElement('div');
    notice.className = 's2-rate-notice';
    notice.textContent = 'Data from OpenAlex (Semantic Scholar rate limited, resets in ~5 min)';
    elements.paperDetails.appendChild(notice);
  }

  renderVersions(allLocations);
}

/**
 * Display paper info from OpenAlex data.
 * Renders immediately, then refines with published version search for preprints.
 */
function displayPaperFromOpenAlex() {
  const work = state.openalexData;
  const meta = state.paperInfo?.metadata || {};

  // Title
  elements.paperTitle.textContent = work.title || meta.title || 'Unknown title';

  // Authors — expandable if more than 3
  renderAuthors(work.authorships, meta.authors);

  // Show optional sections based on settings
  showOptionalSections();

  // Use pre-fetched versions if available, otherwise fetch in popup
  const otherVersions = state.otherVersions;
  if (otherVersions && otherVersions.length > 0) {
    console.log('[Paperswipe] Using pre-fetched versions:', otherVersions.length);
    const publishedVersion = otherVersions.find(r =>
      r.type !== 'preprint' && r.type !== 'posted-content'
    );
    const bestOther = publishedVersion || otherVersions[0];
    buildAndRenderTags(work, bestOther, otherVersions);
  } else {
    // Render immediately with what we have
    buildAndRenderTags(work, null);

    // Fallback: fetch versions in popup if not pre-fetched (e.g., from search result selection)
    if (work.title && !otherVersions) {
      searchOpenAlex(`"${work.title}"`).then(results => {
        const versions = results.filter(r =>
          r.id !== work.id
          && r.title?.toLowerCase() === work.title.toLowerCase()
        );
        if (versions.length === 0) return;

        const publishedVersion = versions.find(r =>
          r.type !== 'preprint' && r.type !== 'posted-content'
        );
        const bestOther = publishedVersion || versions[0];
        buildAndRenderTags(work, bestOther, versions);
      }).catch(e => {
        console.warn('[Paperswipe] Refinement search failed:', e);
      });
    }
  }
}

/**
 * Merge locations from two OpenAlex work objects, deduplicating by source name
 */
function mergeLocations(locs1, locs2) {
  // Deduplicate by source name, then also by URL to avoid duplicate links
  const byName = new Map();
  for (const loc of [...locs1, ...locs2]) {
    const name = loc.source?.display_name || deriveSourceName(loc);
    if (!name) continue;
    const existing = byName.get(name);
    if (!existing
      || (!existing.landing_page_url && loc.landing_page_url)
      || (existing.version === 'submittedVersion' && loc.version === 'publishedVersion')) {
      byName.set(name, loc);
    }
  }
  // Also deduplicate by landing_page_url to remove duplicate links
  const byUrl = new Map();
  for (const loc of byName.values()) {
    const url = loc.landing_page_url;
    if (url) {
      const existing = byUrl.get(url);
      if (existing) {
        // Keep the one with a more specific source type
        const priority = { journal: 0, conference: 1, repository: 2 };
        if ((priority[loc.source?.type] ?? 3) < (priority[existing.source?.type] ?? 3)) {
          // Remove the less specific one from byName
          const existingName = existing.source?.display_name || deriveSourceName(existing);
          byName.delete(existingName);
          byUrl.set(url, loc);
        } else {
          const locName = loc.source?.display_name || deriveSourceName(loc);
          byName.delete(locName);
        }
        continue;
      }
      byUrl.set(url, loc);
    }
  }
  return [...byName.values()];
}

/**
 * Derive a source name from a location when source.display_name is missing.
 * Uses raw_source_name (OpenAlex fallback) before URL-based guessing.
 */
function deriveSourceName(loc) {
  // OpenAlex provides raw_source_name when source is null
  if (loc.raw_source_name) return loc.raw_source_name;

  const url = loc.landing_page_url || loc.pdf_url || '';
  if (!url) return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    // Skip DOI redirects — they're not actual sources
    if (host === 'doi.org' || host === 'dx.doi.org') return null;
    const known = {
      'arxiv.org': 'arXiv',
      'biorxiv.org': 'bioRxiv',
      'medrxiv.org': 'medRxiv',
      'pubmed.ncbi.nlm.nih.gov': 'PubMed',
      'ncbi.nlm.nih.gov': 'PubMed Central',
      'semanticscholar.org': 'Semantic Scholar',
      'europepmc.org': 'Europe PMC',
      'hal.science': 'HAL',
      'openaccess.thecvf.com': 'CVF Open Access',
      'ieeexplore.ieee.org': 'IEEE Xplore',
      'dl.acm.org': 'ACM Digital Library',
      'link.springer.com': 'Springer',
      'sciencedirect.com': 'ScienceDirect',
      'nature.com': 'Nature',
      'science.org': 'Science',
      'pnas.org': 'PNAS',
    };
    return known[host] || host;
  } catch {
    return null;
  }
}

/**
 * Render the versions/locations section
 */
function renderVersions(locations) {
  const container = elements.paperVersions;
  if (!container) return;

  // Locations are already deduplicated by mergeLocations
  // Filter out Semantic Scholar from OA locations — we add our own S2 row with richer data
  const uniqueLocs = locations.filter(loc => {
    const name = loc.source?.display_name || deriveSourceName(loc);
    if (!name) return false;
    if (state.s2Data?.url && name === 'Semantic Scholar') return false;
    return true;
  });
  if (uniqueLocs.length === 0 && !state.s2Data?.url) {
    container.classList.add('hidden');
    return;
  }

  // Sort: published version first, then accepted, then submitted
  const versionOrder = { publishedVersion: 0, acceptedVersion: 1, submittedVersion: 2 };
  uniqueLocs.sort((a, b) =>
    (versionOrder[a.version] ?? 3) - (versionOrder[b.version] ?? 3)
  );

  container.innerHTML = '';
  const header = document.createElement('span');
  header.className = 'versions-label';
  header.textContent = 'Available versions';
  container.appendChild(header);

  const list = document.createElement('div');
  list.className = 'versions-list';

  const externalLinkSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

  for (const loc of uniqueLocs) {
    const sourceNameFull = loc.source?.display_name || deriveSourceName(loc) || 'Unknown';
    const sourceName = shortenVenueName(sourceNameFull);
    const sourceType = loc.source?.type;
    const version = loc.version;

    // Version badge text
    let badge = 'Source';
    if (version === 'publishedVersion') badge = 'Published';
    else if (version === 'acceptedVersion') badge = 'Accepted';
    else if (version === 'submittedVersion') badge = 'Preprint';
    else if (sourceType === 'journal' || sourceType === 'conference') badge = 'Published';
    else if (sourceType === 'repository') badge = 'Repository';

    const row = document.createElement('a');
    row.className = 'version-row';
    if (loc.landing_page_url) {
      row.href = loc.landing_page_url;
      row.target = '_blank';
      row.rel = 'noopener';
    } else {
      row.classList.add('no-link');
    }

    const badgeEl = document.createElement('span');
    badgeEl.className = `version-badge version-${badge.toLowerCase()}`;
    badgeEl.textContent = badge;

    const nameEl = document.createElement('span');
    nameEl.className = 'version-name';
    nameEl.textContent = sourceName;
    if (sourceName !== sourceNameFull) nameEl.title = sourceNameFull;

    row.appendChild(badgeEl);
    row.appendChild(nameEl);

    if (loc.landing_page_url) {
      const linkEl = document.createElement('span');
      linkEl.className = 'version-link-icon';
      linkEl.innerHTML = externalLinkSvg;
      row.appendChild(linkEl);
    }

    list.appendChild(row);
  }

  // Add Semantic Scholar row if S2 data available
  const s2 = state.s2Data;
  if (s2?.url) {
    const s2Row = document.createElement('a');
    s2Row.className = 'version-row';
    s2Row.href = s2.url;
    s2Row.target = '_blank';
    s2Row.rel = 'noopener';

    const s2Badge = document.createElement('span');
    s2Badge.className = 'version-badge version-source';
    s2Badge.textContent = 'Source';

    const s2Name = document.createElement('span');
    s2Name.className = 'version-name';
    s2Name.textContent = 'Semantic Scholar';

    s2Row.appendChild(s2Badge);
    s2Row.appendChild(s2Name);

    if (s2.citationCount > 0) {
      const s2Cite = document.createElement('span');
      s2Cite.className = 'version-citations';
      const cnt = s2.citationCount >= 1000
        ? `${(s2.citationCount / 1000).toFixed(1)}k`
        : String(s2.citationCount);
      s2Cite.textContent = `${cnt} cited`;
      s2Row.appendChild(s2Cite);
    }

    const s2Link = document.createElement('span');
    s2Link.className = 'version-link-icon';
    s2Link.innerHTML = externalLinkSvg;
    s2Row.appendChild(s2Link);

    list.appendChild(s2Row);
  }

  container.appendChild(list);
  container.classList.remove('hidden');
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

  // Fetch S2 data for the selected paper (use DOI or title)
  try {
    const s2Result = await chrome.runtime.sendMessage({
      action: 'fetchS2Data',
      paperInfo: paper.doi
        ? { type: 'doi', id: paper.doi.replace(/^https?:\/\/doi\.org\//, ''), title: paper.title }
        : { type: 'title_search', id: paper.title },
      doi: paper.doi || null,
      title: paper.title || null,
    });
    state.s2Data = s2Result?.s2Data || null;
    state.s2RateLimited = s2Result?.rateLimited || false;
  } catch (e) {
    console.warn('[Paperswipe] S2 fetch for search result failed:', e);
  }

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
document.getElementById('banner-login-btn')?.addEventListener('click', handleLogin);
elements.retryBtn.addEventListener('click', handleRetry);
elements.hotBtn.addEventListener('click', handleHotClick);
elements.bookmarkBtn.addEventListener('click', handleBookmarkClick);

// Citation export handlers
if (elements.copyBibtexBtn) {
  elements.copyBibtexBtn.addEventListener('click', async () => {
    if (!state.openalexData) return;
    const bibtex = generateBibTeX(state.openalexData, state.s2Data);
    await navigator.clipboard.writeText(bibtex);
    showCopyFeedback(elements.copyBibtexBtn, 'Copied!');
  });
}
if (elements.copyRisBtn) {
  elements.copyRisBtn.addEventListener('click', async () => {
    if (!state.openalexData) return;
    const ris = generateRIS(state.openalexData, state.s2Data);
    await navigator.clipboard.writeText(ris);
    showCopyFeedback(elements.copyRisBtn, 'Copied!');
  });
}

// Show optional sections (export, zotero, related) based on settings
async function showOptionalSections() {
  const settings = await chrome.storage.local.get({
    exportEnabled: true,
    zoteroEnabled: true,
  });

  if (settings.exportEnabled && elements.citationExport) {
    elements.citationExport.classList.remove('hidden');
  }
  if (settings.zoteroEnabled) {
    showZoteroSection();
  }
}

// Zotero import — auto-fetch libraries when section is shown
function showZoteroMessage(text) {
  if (!elements.localSaveMessage) return;
  elements.localSaveMessageText.textContent = text;
  elements.localSaveMessage.classList.remove('hidden');
  setTimeout(() => {
    elements.localSaveMessage.classList.add('hidden');
  }, 5000);
}

async function showZoteroSection() {
  if (!elements.zoteroSave) return;

  // Check if Zotero integration is enabled
  const { zoteroEnabled } = await chrome.storage.local.get({ zoteroEnabled: true });
  if (!zoteroEnabled) return;

  elements.zoteroSave.classList.remove('hidden');

  try {
    // Ping Zotero
    const ping = await fetch('http://127.0.0.1:23119/connector/ping').catch(() => null);
    if (!ping || !ping.ok) {
      elements.librarySelect.innerHTML = '';
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Zotero is not running';
      opt.disabled = true;
      elements.librarySelect.appendChild(opt);
      elements.librarySaveBtn.disabled = true;
      return;
    }

    // Fetch libraries and collections
    const res = await fetch('http://127.0.0.1:23119/connector/getSelectedCollection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    if (!res.ok) {
      elements.librarySelect.innerHTML = '<option disabled>Could not load libraries</option>';
      elements.librarySaveBtn.disabled = true;
      return;
    }

    const data = await res.json();
    const targets = data.targets || [];
    if (targets.length === 0) {
      elements.librarySelect.innerHTML = '<option disabled>No editable libraries</option>';
      elements.librarySaveBtn.disabled = true;
      return;
    }

    // Determine currently selected target ID
    const selectedTargetId = data.id ? `C${data.id}` : `L${data.libraryID}`;

    // Populate dropdown
    const select = elements.librarySelect;
    select.innerHTML = '';
    for (const target of targets) {
      const option = document.createElement('option');
      option.value = target.id;
      const indent = '\u00A0\u00A0'.repeat(target.level || 0);
      option.textContent = indent + target.name;
      if (target.id === selectedTargetId) option.selected = true;
      select.appendChild(option);
    }
    elements.librarySaveBtn.disabled = false;
  } catch {
    elements.librarySelect.innerHTML = '<option disabled>Zotero is not running</option>';
    elements.librarySaveBtn.disabled = true;
  }
}

// Library save button
if (elements.librarySaveBtn) {
  elements.librarySaveBtn.addEventListener('click', async () => {
    if (!state.openalexData) return;
    const targetId = elements.librarySelect.value;
    if (!targetId) return;

    const btn = elements.librarySaveBtn;
    const originalText = btn.textContent;
    btn.textContent = 'Saving...';
    btn.disabled = true;

    try {
      const sessionID = crypto.randomUUID();
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const pageUrl = tab?.url || '';
      const pdfUrl = derivePdfUrl(pageUrl);

      // 1. Save item metadata (no PDF attachment — we upload it separately)
      const payload = generateZoteroPayload(state.openalexData, state.s2Data);
      payload.sessionID = sessionID;
      payload.uri = pageUrl;

      const res = await fetch('http://127.0.0.1:23119/connector/saveItems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        showZoteroMessage('Failed to save to Zotero.');
        return;
      }

      // 2. Move to selected library/collection
      await fetch('http://127.0.0.1:23119/connector/updateSession', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionID, target: targetId }),
      });

      // 3. Download and attach PDF (non-blocking — item already saved)
      if (pdfUrl) {
        uploadPdfToZotero(pdfUrl, sessionID).catch(e =>
          console.warn('[Paperswipe] PDF attachment failed:', e)
        );
      }

      btn.textContent = 'Saved!';
      btn.classList.add('success');
      setTimeout(() => {
        btn.textContent = originalText;
        btn.classList.remove('success');
      }, 2000);
    } catch {
      showZoteroMessage('Failed to save. Is Zotero running?');
    } finally {
      btn.disabled = false;
      if (btn.textContent === 'Saving...') btn.textContent = originalText;
    }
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

// Settings panel
const settingsBtn = document.getElementById('settings-btn');
const settingsPanel = document.getElementById('settings-panel');
const exportEnabledCheckbox = document.getElementById('export-enabled');
const zoteroEnabledCheckbox = document.getElementById('zotero-enabled');

if (settingsBtn && settingsPanel) {
  settingsBtn.addEventListener('click', () => {
    settingsPanel.classList.toggle('hidden');
  });
}

// Load persisted settings
chrome.storage.local.get({ exportEnabled: true, zoteroEnabled: true }, (result) => {
  if (exportEnabledCheckbox) exportEnabledCheckbox.checked = result.exportEnabled;
  if (zoteroEnabledCheckbox) zoteroEnabledCheckbox.checked = result.zoteroEnabled;
});

// Export toggle
if (exportEnabledCheckbox) {
  exportEnabledCheckbox.addEventListener('change', () => {
    const enabled = exportEnabledCheckbox.checked;
    chrome.storage.local.set({ exportEnabled: enabled });
    if (elements.citationExport) {
      elements.citationExport.classList.toggle('hidden', !enabled || !state.openalexData);
    }
  });
}

// Zotero toggle
if (zoteroEnabledCheckbox) {
  zoteroEnabledCheckbox.addEventListener('change', () => {
    const enabled = zoteroEnabledCheckbox.checked;
    chrome.storage.local.set({ zoteroEnabled: enabled });
    if (elements.zoteroSave) {
      if (enabled && state.openalexData) {
        showZoteroSection();
      } else {
        elements.zoteroSave.classList.add('hidden');
      }
    }
  });
}

// Initialize on load
init();
