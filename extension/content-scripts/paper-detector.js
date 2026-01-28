// Paper detection content script
// Extracts paper identifiers from any page

(function() {
  'use strict';

  /**
   * Detect paper information from the current page
   * @returns {Object|null} Paper info with type and id, or null if not detected
   */
  async function detectPaper() {
    const url = window.location.href;
    const hostname = window.location.hostname;

    console.log('[Paperswipe] Detecting paper on:', hostname, url);

    // URL-based detection first (fast and reliable)
    // For arXiv (both PDF and abstract pages)
    if (hostname.includes('arxiv.org')) {
      console.log('[Paperswipe] Detected arXiv domain, running detectArxiv');
      const arxivResult = detectArxiv(url);
      console.log('[Paperswipe] arXiv detection result:', arxivResult);
      if (arxivResult) return arxivResult;
    }
    if (hostname.includes('biorxiv.org')) {
      return detectBiorxiv(url);
    }
    if (hostname.includes('medrxiv.org')) {
      return detectMedrxiv(url);
    }
    if (hostname.includes('doi.org')) {
      return detectDoiOrg(url);
    }
    if (hostname.includes('pubmed.ncbi.nlm.nih.gov')) {
      return detectPubmed(url);
    }
    if (hostname.includes('nature.com')) {
      return detectNature(url);
    }
    if (hostname.includes('sciencedirect.com')) {
      return detectScienceDirect(url);
    }
    if (hostname.includes('springer.com') || hostname.includes('link.springer.com')) {
      return detectSpringer(url);
    }
    if (hostname.includes('wiley.com')) {
      return detectWiley(url);
    }
    if (hostname.includes('plos.org')) {
      return detectPlos(url);
    }
    if (hostname.includes('openalex.org')) {
      return detectOpenAlex(url);
    }
    if (hostname.includes('semanticscholar.org')) {
      return detectSemanticScholar(url);
    }
    if (hostname.includes('scholar.google')) {
      return detectGoogleScholar();
    }

    // Try generic DOI detection from URL
    const urlDoi = detectDoiFromUrl(url);
    if (urlDoi) return urlDoi;

    // Try DOI from meta tags
    const metaDoi = detectDoiFromMeta();
    if (metaDoi) return metaDoi;

    // Try DOI from page content (links, text)
    const contentDoi = detectDoiFromContent();
    if (contentDoi) return contentDoi;

    return null;
  }

  /**
   * Extract arXiv ID from URL
   */
  function detectArxiv(url) {
    const patterns = [
      /arxiv\.org\/abs\/(\d{4}\.\d{4,5}(?:v\d+)?)/,
      /arxiv\.org\/pdf\/(\d{4}\.\d{4,5}(?:v\d+)?)/,
      /arxiv\.org\/abs\/([a-z-]+\/\d{7})/,
      /arxiv\.org\/pdf\/([a-z-]+\/\d{7})/,
    ];

    // Also try to get DOI from page meta tags - arXiv papers have DOIs like 10.48550/arXiv.2501.12345
    const doiMeta = document.querySelector('meta[name="citation_doi"]');
    const arxivDoi = doiMeta?.getAttribute('content');

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) {
        const id = match[1].replace(/v\d+$/, '');
        // Get metadata immediately for arXiv pages
        const metadata = getPageMetadata();

        // If we have a DOI, use that as it's more reliable in OpenAlex
        if (arxivDoi) {
          const cleanDoi = arxivDoi.replace(/^https?:\/\/doi\.org\//, '');
          return {
            type: 'doi',
            id: cleanDoi,
            arxivId: id,
            source: 'arxiv',
            url: url,
            metadata: metadata
          };
        }
        return {
          type: 'arxiv',
          id: id,
          source: 'arxiv',
          url: url,
          metadata: metadata
        };
      }
    }
    // Fallback to DOI from meta tags
    const metaDoi = detectDoiFromMeta('arxiv');
    if (metaDoi) {
      metaDoi.metadata = getPageMetadata();
    }
    return metaDoi;
  }

  /**
   * Extract bioRxiv DOI from URL
   */
  function detectBiorxiv(url) {
    const match = url.match(/biorxiv\.org\/content\/(10\.\d{4,}\/[^\s/]+)/);
    if (match) {
      const doi = match[1].replace(/v\d+$/, '');
      return { type: 'doi', id: doi, source: 'biorxiv', url };
    }
    return detectDoiFromMeta('biorxiv');
  }

  /**
   * Extract medRxiv DOI from URL
   */
  function detectMedrxiv(url) {
    const match = url.match(/medrxiv\.org\/content\/(10\.\d{4,}\/[^\s/]+)/);
    if (match) {
      const doi = match[1].replace(/v\d+$/, '');
      return { type: 'doi', id: doi, source: 'medrxiv', url };
    }
    return detectDoiFromMeta('medrxiv');
  }

  /**
   * Extract DOI from doi.org URL
   */
  function detectDoiOrg(url) {
    const match = url.match(/doi\.org\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: match[1], source: 'doi.org', url };
    }
    return null;
  }

  /**
   * Extract from PubMed
   */
  function detectPubmed(url) {
    // Try to get DOI from meta tags first
    const metaDoi = detectDoiFromMeta('pubmed');
    if (metaDoi) return metaDoi;

    // Extract PMID from URL
    const match = url.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/);
    if (match) {
      return { type: 'pmid', id: match[1], source: 'pubmed', url };
    }
    return null;
  }

  /**
   * Extract from Nature
   */
  function detectNature(url) {
    const match = url.match(/nature\.com\/articles\/([a-zA-Z0-9-]+)/);
    if (match) {
      const metaDoi = detectDoiFromMeta('nature');
      if (metaDoi) return metaDoi;
    }
    return detectDoiFromMeta('nature');
  }

  /**
   * Extract from ScienceDirect
   */
  function detectScienceDirect(url) {
    return detectDoiFromMeta('sciencedirect');
  }

  /**
   * Extract from Springer
   */
  function detectSpringer(url) {
    const match = url.match(/link\.springer\.com\/article\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: decodeURIComponent(match[1]), source: 'springer', url };
    }
    return detectDoiFromMeta('springer');
  }

  /**
   * Extract from Wiley
   */
  function detectWiley(url) {
    const match = url.match(/onlinelibrary\.wiley\.com\/doi\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: decodeURIComponent(match[1]), source: 'wiley', url };
    }
    return detectDoiFromMeta('wiley');
  }

  /**
   * Extract from PLOS
   */
  function detectPlos(url) {
    return detectDoiFromMeta('plos');
  }

  /**
   * Extract OpenAlex ID from URL
   */
  function detectOpenAlex(url) {
    const match = url.match(/openalex\.org\/(W\d+)/);
    if (match) {
      return { type: 'openalex', id: match[1], source: 'openalex', url };
    }
    return null;
  }

  /**
   * Extract from Semantic Scholar
   */
  function detectSemanticScholar(url) {
    // Try DOI first
    const metaDoi = detectDoiFromMeta('semanticscholar');
    if (metaDoi) return metaDoi;

    // Extract Semantic Scholar ID
    const match = url.match(/semanticscholar\.org\/paper\/[^/]+\/([a-f0-9]+)/);
    if (match) {
      return { type: 's2', id: match[1], source: 'semanticscholar', url };
    }
    return null;
  }

  /**
   * Extract from Google Scholar (limited - get DOI from citation links)
   */
  function detectGoogleScholar() {
    // Google Scholar pages often have links to the actual paper
    // Try to find a DOI link
    const doiLinks = document.querySelectorAll('a[href*="doi.org"]');
    for (const link of doiLinks) {
      const match = link.href.match(/doi\.org\/(10\.\d{4,}\/[^\s?#]+)/);
      if (match) {
        return { type: 'doi', id: match[1], source: 'google_scholar', url: window.location.href };
      }
    }
    return null;
  }

  /**
   * Try to extract DOI from URL (generic)
   */
  function detectDoiFromUrl(url) {
    // Match DOI patterns in URL
    const patterns = [
      /\/doi\/(10\.\d{4,}\/[^\s?#]+)/,
      /doi[=:](10\.\d{4,}\/[^\s&?#]+)/i,
      /\/(10\.\d{4,}\/[^\s?#/]+)(?:\/|$)/,
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) {
        return {
          type: 'doi',
          id: decodeURIComponent(match[1]),
          source: 'url',
          url: url
        };
      }
    }
    return null;
  }

  /**
   * Try to extract DOI from page meta tags
   */
  function detectDoiFromMeta(source = 'meta') {
    // Common DOI meta tag names
    const selectors = [
      'meta[name="citation_doi"]',
      'meta[name="DC.Identifier"][scheme="doi"]',
      'meta[name="DC.identifier"][scheme="doi"]',
      'meta[property="citation_doi"]',
      'meta[name="doi"]',
      'meta[name="DOI"]',
      'meta[property="og:url"][content*="doi.org"]',
      'meta[name="prism.doi"]',
    ];

    for (const selector of selectors) {
      const meta = document.querySelector(selector);
      if (meta) {
        let doi = meta.getAttribute('content');
        if (doi) {
          // Clean the DOI
          doi = doi.replace(/^https?:\/\/doi\.org\//, '');
          doi = doi.replace(/^doi:?\s*/i, '');
          if (doi.startsWith('10.')) {
            return { type: 'doi', id: doi, source, url: window.location.href };
          }
        }
      }
    }
    return null;
  }

  /**
   * Try to extract DOI from page content
   */
  function detectDoiFromContent() {
    // Look for DOI links
    const doiLinks = document.querySelectorAll('a[href*="doi.org/10."]');
    if (doiLinks.length > 0) {
      const match = doiLinks[0].href.match(/doi\.org\/(10\.\d{4,}\/[^\s?#]+)/);
      if (match) {
        return { type: 'doi', id: match[1], source: 'page_link', url: window.location.href };
      }
    }

    // Look for DOI text pattern in specific elements
    const doiContainers = document.querySelectorAll('.doi, [class*="doi"], [id*="doi"]');
    for (const container of doiContainers) {
      const text = container.textContent;
      const match = text.match(/10\.\d{4,}\/[^\s<>"]+/);
      if (match) {
        return { type: 'doi', id: match[0], source: 'page_text', url: window.location.href };
      }
    }

    return null;
  }

  /**
   * Get additional metadata from the page
   */
  function getPageMetadata() {
    const metadata = {};

    // Title - try multiple sources
    const titleMeta = document.querySelector('meta[name="citation_title"]');
    if (titleMeta && titleMeta.getAttribute('content')) {
      metadata.title = titleMeta.getAttribute('content');
    } else {
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle && ogTitle.getAttribute('content')) {
        metadata.title = ogTitle.getAttribute('content');
      } else {
        // For arXiv, try to extract from page structure
        const arxivTitle = document.querySelector('.title.mathjax, h1.title');
        if (arxivTitle) {
          metadata.title = arxivTitle.textContent.replace(/^Title:\s*/i, '').trim();
        } else {
          metadata.title = document.title;
        }
      }
    }

    // Authors - try multiple sources
    const authorMetas = document.querySelectorAll('meta[name="citation_author"]');
    if (authorMetas.length > 0) {
      metadata.authors = Array.from(authorMetas).map(m => m.getAttribute('content')).filter(Boolean);
    } else {
      // For arXiv, try to extract from page structure
      const arxivAuthors = document.querySelector('.authors');
      if (arxivAuthors) {
        const authorLinks = arxivAuthors.querySelectorAll('a');
        if (authorLinks.length > 0) {
          metadata.authors = Array.from(authorLinks).map(a => a.textContent.trim()).filter(Boolean);
        } else {
          const authorText = arxivAuthors.textContent.replace(/^Authors?:\s*/i, '').trim();
          metadata.authors = authorText.split(/,\s*/).filter(Boolean);
        }
      }
    }

    // Publication date
    const dateMeta = document.querySelector('meta[name="citation_publication_date"], meta[name="citation_date"], meta[name="citation_online_date"], meta[name="DC.Date"]');
    if (dateMeta && dateMeta.getAttribute('content')) {
      metadata.publicationDate = dateMeta.getAttribute('content');
    } else {
      // For arXiv, try submission date
      const dateDiv = document.querySelector('.dateline');
      if (dateDiv) {
        const dateMatch = dateDiv.textContent.match(/\d{1,2}\s+\w+\s+\d{4}|\d{4}/);
        if (dateMatch) {
          metadata.publicationDate = dateMatch[0];
        }
      }
    }

    // Abstract
    const abstractEl = document.querySelector('.abstract, blockquote.abstract, #abs, [class*="abstract"]');
    if (abstractEl) {
      metadata.abstract = abstractEl.textContent.replace(/^Abstract[:\s]*/i, '').trim().slice(0, 1000);
    }

    console.log('Extracted metadata:', metadata);
    return metadata;
  }

  // Detect paper and store result
  let paperInfo = null;

  // Initialize detection (async)
  async function init() {
    paperInfo = await detectPaper();
    if (paperInfo) {
      paperInfo.metadata = paperInfo.metadata || getPageMetadata();
    }

    // Store paper info for popup to retrieve
    if (paperInfo) {
      chrome.storage.session.set({ currentPaper: paperInfo });
    } else {
      chrome.storage.session.remove('currentPaper');
    }
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('[Paperswipe] Content script received message:', request.action);
    if (request.action === 'getPaperInfo') {
      console.log('[Paperswipe] Current paperInfo:', paperInfo);
      // If not yet initialized, detect now
      if (paperInfo === null) {
        console.log('[Paperswipe] Paper info is null, detecting...');
        detectPaper().then((info) => {
          paperInfo = info;
          if (paperInfo) {
            paperInfo.metadata = paperInfo.metadata || getPageMetadata();
          }
          console.log('[Paperswipe] Detected paper info:', paperInfo);
          sendResponse(paperInfo);
        }).catch((error) => {
          console.error('[Paperswipe] Detection error:', error);
          sendResponse(null);
        });
        return true; // Keep channel open for async response
      }
      sendResponse(paperInfo);
    }
    return true;
  });

  // Start initialization
  init();
})();
