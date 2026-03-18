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
    if (hostname.includes('ieeexplore.ieee.org')) {
      const ieeeResult = detectIEEE(url);
      if (ieeeResult) return ieeeResult;
    }
    // These site-specific detectors fall through to generic detection if they return null,
    // since many of these sites DO have standard citation meta tags as well.
    if (hostname.includes('thecvf.com')) {
      console.log('[Paperswipe] Detected CVF domain, running detectCVF');
      const cvfResult = detectCVF(url);
      console.log('[Paperswipe] CVF detection result:', cvfResult);
      if (cvfResult) return cvfResult;
    }
    if (hostname.includes('aclanthology.org')) {
      const aclResult = detectACLAnthology(url);
      if (aclResult) return aclResult;
    }
    if (hostname.includes('proceedings.mlr.press')) {
      const mlrResult = detectMLR(url);
      if (mlrResult) return mlrResult;
    }
    if (hostname.includes('papers.nips.cc') || hostname.includes('proceedings.neurips.cc')) {
      const neuripsResult = detectNeurIPS(url);
      if (neuripsResult) return neuripsResult;
    }

    // --- Additional academic publishers & databases ---

    // JSTOR
    if (hostname.includes('jstor.org')) {
      const r = detectJSTOR(url);
      if (r) return r;
    }
    // ACM Digital Library
    if (hostname.includes('dl.acm.org')) {
      const r = detectACM(url);
      if (r) return r;
    }
    // Taylor & Francis
    if (hostname.includes('tandfonline.com')) {
      const r = detectTaylorFrancis(url);
      if (r) return r;
    }
    // SAGE Journals
    if (hostname.includes('sagepub.com')) {
      const r = detectSAGE(url);
      if (r) return r;
    }
    // Oxford Academic (OUP)
    if (hostname.includes('academic.oup.com')) {
      const r = detectOxfordAcademic(url);
      if (r) return r;
    }
    // Cambridge University Press
    if (hostname.includes('cambridge.org')) {
      const r = detectCambridge(url);
      if (r) return r;
    }
    // ACS Publications (American Chemical Society)
    if (hostname.includes('pubs.acs.org')) {
      const r = detectACS(url);
      if (r) return r;
    }
    // RSC Publishing (Royal Society of Chemistry)
    if (hostname.includes('pubs.rsc.org')) {
      const r = detectRSC(url);
      if (r) return r;
    }
    // APS (Physical Review / American Physical Society)
    if (hostname.includes('journals.aps.org')) {
      const r = detectAPS(url);
      if (r) return r;
    }
    // Science / AAAS
    if (hostname.includes('science.org') || hostname.includes('sciencemag.org')) {
      const r = detectScience(url);
      if (r) return r;
    }
    // Cell Press (cell.com, including Lancet)
    if (hostname.includes('cell.com') || hostname.includes('thelancet.com')) {
      const r = detectCellPress(url);
      if (r) return r;
    }
    // PNAS
    if (hostname.includes('pnas.org')) {
      const r = detectPNAS(url);
      if (r) return r;
    }
    // Frontiers
    if (hostname.includes('frontiersin.org')) {
      const r = detectFrontiers(url);
      if (r) return r;
    }
    // MDPI
    if (hostname.includes('mdpi.com')) {
      const r = detectMDPI(url);
      if (r) return r;
    }
    // Annual Reviews
    if (hostname.includes('annualreviews.org')) {
      const r = detectAnnualReviews(url);
      if (r) return r;
    }
    // NEJM (New England Journal of Medicine)
    if (hostname.includes('nejm.org')) {
      const r = detectNEJM(url);
      if (r) return r;
    }
    // BMJ
    if (hostname.includes('bmj.com')) {
      const r = detectBMJ(url);
      if (r) return r;
    }
    // ResearchGate
    if (hostname.includes('researchgate.net')) {
      const r = detectResearchGate(url);
      if (r) return r;
    }
    // SSRN
    if (hostname.includes('ssrn.com')) {
      const r = detectSSRN(url);
      if (r) return r;
    }
    // OpenReview
    if (hostname.includes('openreview.net')) {
      const r = detectOpenReview(url);
      if (r) return r;
    }
    // AIP / Scitation
    if (hostname.includes('aip.scitation.org') || hostname.includes('pubs.aip.org')) {
      const r = detectAIP(url);
      if (r) return r;
    }
    // IOP Science
    if (hostname.includes('iopscience.iop.org')) {
      const r = detectIOP(url);
      if (r) return r;
    }
    // EuropePMC
    if (hostname.includes('europepmc.org')) {
      const r = detectEuropePMC(url);
      if (r) return r;
    }
    // De Gruyter
    if (hostname.includes('degruyter.com')) {
      const r = detectDeGruyter(url);
      if (r) return r;
    }
    // Project MUSE
    if (hostname.includes('muse.jhu.edu')) {
      const r = detectProjectMUSE(url);
      if (r) return r;
    }
    // Emerald Insight
    if (hostname.includes('emerald.com')) {
      const r = detectEmerald(url);
      if (r) return r;
    }
    // Karger
    if (hostname.includes('karger.com')) {
      const r = detectKarger(url);
      if (r) return r;
    }
    // Thieme
    if (hostname.includes('thieme-connect.com') || hostname.includes('thieme.com')) {
      const r = detectThieme(url);
      if (r) return r;
    }
    // BioOne
    if (hostname.includes('bioone.org')) {
      const r = detectBioOne(url);
      if (r) return r;
    }
    // Scopus
    if (hostname.includes('scopus.com')) {
      const r = detectScopus(url);
      if (r) return r;
    }
    // arXiv Vanity / ar5iv (rendered arXiv papers)
    if (hostname.includes('arxiv-vanity.com') || hostname.includes('ar5iv')) {
      const r = detectArxivVanity(url);
      if (r) return r;
    }
    // DOAJ (Directory of Open Access Journals)
    if (hostname.includes('doaj.org')) {
      const r = detectDOAJ(url);
      if (r) return r;
    }
    // Hindawi (now part of Wiley)
    if (hostname.includes('hindawi.com')) {
      const r = detectHindawi(url);
      if (r) return r;
    }
    // Ingenta Connect
    if (hostname.includes('ingentaconnect.com')) {
      const r = detectIngenta(url);
      if (r) return r;
    }
    // Mary Ann Liebert
    if (hostname.includes('liebertpub.com')) {
      const r = detectLiebert(url);
      if (r) return r;
    }
    // Wolters Kluwer / LWW (Lippincott)
    if (hostname.includes('lww.com') || hostname.includes('wkhealth.com')) {
      const r = detectLWW(url);
      if (r) return r;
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

    // Try JSON-LD / schema.org structured data (ScholarlyArticle etc.)
    const jsonLd = detectFromJsonLd();
    if (jsonLd) return jsonLd;

    // Try COinS (OpenURL bibliographic data in <span class="Z3988">)
    const coins = detectFromCOinS();
    if (coins) return coins;

    // Try comprehensive citation meta-tag scraper (covers most academic sites)
    const citationMeta = detectFromCitationMeta();
    if (citationMeta) return citationMeta;

    // Last resort: smart title extraction with academic signal heuristics
    const titleFallback = detectFromPageTitle();
    if (titleFallback) return titleFallback;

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
   * Extract from IEEE Xplore (ieeexplore.ieee.org)
   * IEEE is a JavaScript SPA — standard meta tags are NOT in the initial HTML.
   * The metadata is embedded in `xplGlobal.document.metadata` (or sometimes
   * `global.document.metadata`) JS object inside a <script> tag.
   */
  function detectIEEE(url) {
    // 1. Try arnumber from URL to construct DOI directly (IEEE DOIs follow 10.1109/*)
    const arnumberMatch = url.match(/arnumber=(\d+)|\/document\/(\d+)/);
    const arnumber = arnumberMatch?.[1] || arnumberMatch?.[2];

    // 2. Parse the embedded xplGlobal.document.metadata JSON (most reliable)
    const ieeeData = parseIEEEMetadata();
    if (ieeeData) {
      const doi = ieeeData.doi;
      const metadata = {
        title: ieeeData.title || null,
        authors: ieeeData.authors?.map(a =>
          [a.firstName, a.lastName].filter(Boolean).join(' ')
        ) || null,
        publicationDate: ieeeData.publicationDate || ieeeData.insertDate || null,
        journal: ieeeData.publicationTitle || null,
        volume: ieeeData.volume || null,
        issue: ieeeData.issue || null,
        pages: ieeeData.startPage && ieeeData.endPage
          ? `${ieeeData.startPage}-${ieeeData.endPage}` : null,
        abstract: ieeeData.abstract?.slice(0, 1000) || null,
        pdfUrl: ieeeData.pdfUrl || null,
      };
      if (doi) {
        return { type: 'doi', id: doi, source: 'ieee', url, metadata };
      }
      if (metadata.title && metadata.title.length > 10) {
        return { type: 'title_search', id: metadata.title, source: 'ieee', url, metadata };
      }
    }

    // 2. Fallback: try meta tags (may work after SPA has rendered)
    const metaDoi = detectDoiFromMeta();
    if (metaDoi) {
      metaDoi.source = 'ieee';
      return metaDoi;
    }

    const citationMeta = detectFromCitationMeta();
    if (citationMeta) {
      citationMeta.source = 'ieee';
      return citationMeta;
    }

    // 3. Fallback: try the SPA-rendered DOM title
    const titleEl = document.querySelector('.document-title, h1.document-title');
    const title = titleEl?.textContent?.trim();
    if (title && title.length > 10) {
      return { type: 'title_search', id: title, source: 'ieee', url, metadata: { title } };
    }

    // 4. Last resort: if we have an arnumber, use IEEE's BibTeX API endpoint
    // The popup/service-worker can resolve this
    if (arnumber) {
      return { type: 'ieee_arnumber', id: arnumber, source: 'ieee', url };
    }

    return null;
  }

  /**
   * Parse IEEE's embedded metadata from the xplGlobal.document.metadata JS variable.
   * (Older pages may use global.document.metadata instead.)
   * This is in a <script> tag in the initial HTML, before the SPA renders.
   */
  function parseIEEEMetadata() {
    // Search ALL script tags — don't filter by type attribute
    const scripts = document.querySelectorAll('script');
    // Try both variable names — xplGlobal is used on current IEEE pages
    const varNames = ['xplGlobal.document.metadata', 'global.document.metadata'];
    for (const script of scripts) {
      const text = script.textContent || '';
      for (const varName of varNames) {
        if (!text.includes(varName)) continue;
        try {
          // Find the variable assignment and extract JSON using brace matching
          const start = text.indexOf(varName);
          const eqIdx = text.indexOf('=', start + varName.length);
          if (eqIdx === -1) continue;
          const braceStart = text.indexOf('{', eqIdx);
          if (braceStart === -1) continue;
          // Match the closing brace by counting depth
          let depth = 0;
          let end = braceStart;
          for (let i = braceStart; i < text.length; i++) {
            if (text[i] === '{') depth++;
            else if (text[i] === '}') {
              depth--;
              if (depth === 0) { end = i + 1; break; }
            }
          }
          if (depth !== 0) continue; // unbalanced braces
          return JSON.parse(text.slice(braceStart, end));
        } catch {
          // Try next varName or script block
        }
      }
    }
    return null;
  }

  /**
   * Extract from CVF Open Access (CVPR, ICCV, ECCV, WACV)
   * Handles both HTML paper pages and direct PDF URLs.
   * HTML pages have structured DOM with title, authors, BibTeX.
   * PDF URLs encode the title in the filename.
   */
  function detectCVF(url) {
    // PDF pages are handled by popup's detectPaperFromPdfUrl() — skip here
    if (/\.pdf(\?|#|$)/i.test(url)) return null;

    // Only match HTML paper pages for DOM scraping
    if (!/_paper\.html/.test(url)) return null;

    // Title is typically in a <div id="papertitle"> or the first large text block
    const titleEl = document.querySelector('#papertitle, #paper_title');
    let title = titleEl?.textContent?.trim();

    // Fallback: look for a prominent heading-like element
    if (!title) {
      // CVF pages sometimes use plain text structure; try first large text
      const allDivs = document.querySelectorAll('div#content div');
      for (const div of allDivs) {
        const text = div.textContent?.trim();
        if (text && text.length > 15 && text.length < 300 && !text.includes('\n')) {
          title = text;
          break;
        }
      }
    }

    // Try to find DOI in BibTeX block
    const bibtexEl = document.querySelector('#bibtex, .bibref, pre');
    if (bibtexEl) {
      const bibtexText = bibtexEl.textContent || '';
      const doiMatch = bibtexText.match(/doi\s*=\s*\{(10\.\d{4,}\/[^}]+)\}/i);
      if (doiMatch) {
        return {
          type: 'doi', id: doiMatch[1], source: 'cvf',
          url, metadata: { title },
        };
      }
    }

    // Try DOI from any link on the page
    const doiFromContent = detectDoiFromContent();
    if (doiFromContent) {
      doiFromContent.source = 'cvf';
      doiFromContent.metadata = { title };
      return doiFromContent;
    }

    if (title && title.length > 10) {
      return {
        type: 'title_search', id: title, source: 'cvf',
        url, metadata: { title },
      };
    }

    return null;
  }

  /**
   * Extract from ACL Anthology
   * Has DOI on the page and structured JS data (paper_params)
   */
  function detectACLAnthology(url) {
    // ACL Anthology has DOIs in format 10.18653/v1/...
    // Try DOI from meta/content first
    const metaDoi = detectDoiFromMeta('aclanthology');
    if (metaDoi) return metaDoi;

    const contentDoi = detectDoiFromContent();
    if (contentDoi) {
      contentDoi.source = 'aclanthology';
      return contentDoi;
    }

    // Try extracting from the page's paper_params JS object
    const scripts = document.querySelectorAll('script');
    for (const script of scripts) {
      const text = script.textContent || '';
      const titleMatch = text.match(/title:\s*"([^"]+)"/);
      if (titleMatch) {
        return {
          type: 'title_search', id: titleMatch[1], source: 'aclanthology',
          url, metadata: { title: titleMatch[1] },
        };
      }
    }

    // Fallback to page heading
    const titleEl = document.querySelector('h2.card-title, h1');
    const title = titleEl?.textContent?.trim();
    if (title && title.length > 10) {
      return {
        type: 'title_search', id: title, source: 'aclanthology',
        url, metadata: { title },
      };
    }

    return null;
  }

  /**
   * Extract from PMLR / proceedings.mlr.press
   * No meta tags, but clean heading structure
   */
  function detectMLR(url) {
    const metaDoi = detectDoiFromMeta('mlr');
    if (metaDoi) return metaDoi;

    // Title is in <h1> or <p class="title">
    const titleEl = document.querySelector('h1, p.title, .paper-title');
    const title = titleEl?.textContent?.trim();

    if (title && title.length > 10) {
      return {
        type: 'title_search', id: title, source: 'mlr',
        url, metadata: { title },
      };
    }

    return null;
  }

  /**
   * Extract from NeurIPS proceedings (papers.nips.cc / proceedings.neurips.cc)
   */
  function detectNeurIPS(url) {
    const metaDoi = detectDoiFromMeta('neurips');
    if (metaDoi) return metaDoi;

    const contentDoi = detectDoiFromContent();
    if (contentDoi) {
      contentDoi.source = 'neurips';
      return contentDoi;
    }

    const titleEl = document.querySelector('h4, h1, .paper-title');
    const title = titleEl?.textContent?.trim();

    if (title && title.length > 10) {
      return {
        type: 'title_search', id: title, source: 'neurips',
        url, metadata: { title },
      };
    }

    return null;
  }

  // =========================================================================
  // Additional academic publisher & database detectors
  // =========================================================================

  /**
   * Helper: extract DOI from a URL path segment like /doi/10.xxxx/yyyy
   * Works for most publishers using DOI-based URLs.
   */
  function extractDoiFromPath(url, source) {
    const match = url.match(/\/doi\/(?:abs\/|full\/|epdf\/|pdf\/|figure\/|epub\/|suppl\/)?(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source, url };
    }
    return null;
  }

  /**
   * Strip common non-DOI URL path suffixes that get captured by greedy regexes.
   * Real DOI path segments never equal these values.
   */
  function cleanDoi(doi) {
    return doi
      .replace(/\/(full|html|abstract|pdf|epdf|epub|summary|suppl|ref|figures?|metrics|peer-review|related|citations|permissions|reprints)\b.*$/i, '')
      .replace(/\/+$/, '');
  }

  /** JSTOR — jstor.org/stable/{id} or /doi/ pages */
  function detectJSTOR(url) {
    // /stable/ URLs contain a JSTOR stable ID; meta tags have the DOI
    const stableMatch = url.match(/jstor\.org\/stable\/(10\.\d{4,}\/[^\s?#]+|\d+|[a-z]\d+)/);
    if (stableMatch) {
      const metaDoi = detectDoiFromMeta('jstor');
      if (metaDoi) return metaDoi;
      // Stable IDs can also be DOIs
      const id = decodeURIComponent(stableMatch[1]);
      if (id.startsWith('10.')) {
        return { type: 'doi', id, source: 'jstor', url };
      }
      // Fallback: the numeric stable ID — use meta tags for DOI
      return detectFromCitationMeta() || null;
    }
    return detectDoiFromMeta('jstor');
  }

  /** ACM Digital Library — dl.acm.org/doi/10.xxxx */
  function detectACM(url) {
    const r = extractDoiFromPath(url, 'acm');
    if (r) return r;
    return detectDoiFromMeta('acm');
  }

  /** Taylor & Francis — tandfonline.com/doi/10.xxxx */
  function detectTaylorFrancis(url) {
    const r = extractDoiFromPath(url, 'taylor_francis');
    if (r) return r;
    return detectDoiFromMeta('taylor_francis');
  }

  /** SAGE Journals — journals.sagepub.com/doi/10.xxxx */
  function detectSAGE(url) {
    const r = extractDoiFromPath(url, 'sage');
    if (r) return r;
    return detectDoiFromMeta('sage');
  }

  /** Oxford Academic — academic.oup.com/journal/article/doi or article-lookup */
  function detectOxfordAcademic(url) {
    // OUP article URLs: /journal-name/article/doi/10.xxxx
    const doiMatch = url.match(/\/article(?:-abstract)?\/doi\/(10\.\d{4,}\/[^\s?#]+)/);
    if (doiMatch) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(doiMatch[1])), source: 'oxford', url };
    }
    // Also handles /article-lookup/doi/10.xxxx
    const lookupMatch = url.match(/\/article-lookup\/doi\/(10\.\d{4,}\/[^\s?#]+)/);
    if (lookupMatch) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(lookupMatch[1])), source: 'oxford', url };
    }
    return detectDoiFromMeta('oxford');
  }

  /** Cambridge University Press — cambridge.org/core/journals/.../article/... */
  function detectCambridge(url) {
    // CUP article URLs contain DOI in meta tags; URL has /article/ with a slug
    const r = extractDoiFromPath(url, 'cambridge');
    if (r) return r;
    return detectDoiFromMeta('cambridge');
  }

  /** ACS Publications — pubs.acs.org/doi/10.xxxx */
  function detectACS(url) {
    const r = extractDoiFromPath(url, 'acs');
    if (r) return r;
    return detectDoiFromMeta('acs');
  }

  /** RSC Publishing — pubs.rsc.org/en/content/articlelanding/... */
  function detectRSC(url) {
    // RSC DOIs typically in meta tags; URLs use /content/articlelanding/year/doi_suffix
    const r = extractDoiFromPath(url, 'rsc');
    if (r) return r;
    return detectDoiFromMeta('rsc');
  }

  /** APS (Physical Review) — journals.aps.org/prl/abstract/10.xxxx */
  function detectAPS(url) {
    const match = url.match(/journals\.aps\.org\/\w+\/abstract\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'aps', url };
    }
    return detectDoiFromMeta('aps');
  }

  /** Science / AAAS — science.org/doi/10.xxxx */
  function detectScience(url) {
    const r = extractDoiFromPath(url, 'science');
    if (r) return r;
    return detectDoiFromMeta('science');
  }

  /** Cell Press — cell.com/journal/fulltext/S0092-... or /doi/ */
  function detectCellPress(url) {
    // Cell uses PII identifiers in URL, but DOI is in meta tags
    const r = extractDoiFromPath(url, 'cell');
    if (r) return r;
    // PII-based URLs: /fulltext/S0092-8674(24)xxxxx
    if (/\/fulltext\/S\d{4}/.test(url) || /\/abstract\/S\d{4}/.test(url)) {
      const metaDoi = detectDoiFromMeta('cell');
      if (metaDoi) return metaDoi;
    }
    return detectDoiFromMeta('cell');
  }

  /** PNAS — pnas.org/doi/10.xxxx */
  function detectPNAS(url) {
    const r = extractDoiFromPath(url, 'pnas');
    if (r) return r;
    return detectDoiFromMeta('pnas');
  }

  /** Frontiers — frontiersin.org/journals/.../articles/10.3389/... */
  function detectFrontiers(url) {
    const match = url.match(/frontiersin\.org\/(?:journals\/[^/]+\/)?articles\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'frontiers', url };
    }
    // Older URL format: /article/10.3389/...
    const match2 = url.match(/frontiersin\.org\/article\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match2) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match2[1])), source: 'frontiers', url };
    }
    return detectDoiFromMeta('frontiers');
  }

  /** MDPI — mdpi.com/journal-id/volume/issue/article-number */
  function detectMDPI(url) {
    // MDPI articles: /2227-7390/12/3/456 or /journal-slug/volume/issue/number
    // DOI is always in meta tags
    return detectDoiFromMeta('mdpi');
  }

  /** Annual Reviews — annualreviews.org/doi/10.xxxx */
  function detectAnnualReviews(url) {
    const r = extractDoiFromPath(url, 'annual_reviews');
    if (r) return r;
    return detectDoiFromMeta('annual_reviews');
  }

  /** NEJM — nejm.org/doi/full/10.xxxx */
  function detectNEJM(url) {
    const r = extractDoiFromPath(url, 'nejm');
    if (r) return r;
    return detectDoiFromMeta('nejm');
  }

  /** BMJ — bmj.com/content/volume/issue or /lookup/doi */
  function detectBMJ(url) {
    const r = extractDoiFromPath(url, 'bmj');
    if (r) return r;
    // BMJ content URLs: /content/380/bmj.p123
    const lookupMatch = url.match(/\/lookup\/doi\/(10\.\d{4,}\/[^\s?#]+)/);
    if (lookupMatch) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(lookupMatch[1])), source: 'bmj', url };
    }
    return detectDoiFromMeta('bmj');
  }

  /** ResearchGate — researchgate.net/publication/{id}_Title */
  function detectResearchGate(url) {
    // RG has DOI in meta tags when available
    const metaDoi = detectDoiFromMeta('researchgate');
    if (metaDoi) return metaDoi;
    // Extract RG publication ID as fallback for title search
    const match = url.match(/researchgate\.net\/publication\/(\d+)/);
    if (match) {
      // Try to get title from the page
      const titleEl = document.querySelector('h1, [itemprop="headline"], .research-detail-header-section__title');
      const title = titleEl?.textContent?.trim();
      if (title && title.length > 10) {
        return { type: 'title_search', id: title, source: 'researchgate', url, metadata: { title } };
      }
    }
    return null;
  }

  /** SSRN — ssrn.com/abstract={id} or papers.ssrn.com/sol3/papers.cfm?abstract_id={id} */
  function detectSSRN(url) {
    const metaDoi = detectDoiFromMeta('ssrn');
    if (metaDoi) return metaDoi;
    // SSRN abstract IDs
    const match = url.match(/abstract_id[=](\d+)/) || url.match(/abstract[=](\d+)/);
    if (match) {
      // SSRN DOIs follow pattern 10.2139/ssrn.{id}
      return { type: 'doi', id: `10.2139/ssrn.${match[1]}`, source: 'ssrn', url };
    }
    return null;
  }

  /** OpenReview — openreview.net/forum?id=xxx or /pdf?id=xxx */
  function detectOpenReview(url) {
    const metaDoi = detectDoiFromMeta('openreview');
    if (metaDoi) return metaDoi;
    const match = url.match(/openreview\.net\/(?:forum|pdf)\?id=([a-zA-Z0-9_-]+)/);
    if (match) {
      // Try title from page
      const titleEl = document.querySelector('h2.citation_title, .note-content-title, h4 > a');
      const title = titleEl?.textContent?.trim();
      if (title && title.length > 10) {
        return { type: 'title_search', id: title, source: 'openreview', url, metadata: { title } };
      }
    }
    return null;
  }

  /** AIP / Scitation — aip.scitation.org/doi/10.xxxx or pubs.aip.org/journal/article */
  function detectAIP(url) {
    const r = extractDoiFromPath(url, 'aip');
    if (r) return r;
    // pubs.aip.org uses /journal/article/doi paths
    const match = url.match(/pubs\.aip\.org\/\w+\/article(?:-abstract)?\/(?:doi\/)?(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'aip', url };
    }
    return detectDoiFromMeta('aip');
  }

  /** IOP Science — iopscience.iop.org/article/10.xxxx */
  function detectIOP(url) {
    const match = url.match(/iopscience\.iop\.org\/article\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'iop', url };
    }
    return detectDoiFromMeta('iop');
  }

  /** EuropePMC — europepmc.org/article/med/{pmid} or /pmc/{pmcid} */
  function detectEuropePMC(url) {
    const metaDoi = detectDoiFromMeta('europepmc');
    if (metaDoi) return metaDoi;
    // PMID from URL
    const pmidMatch = url.match(/europepmc\.org\/article\/med\/(\d+)/i);
    if (pmidMatch) {
      return { type: 'pmid', id: pmidMatch[1], source: 'europepmc', url };
    }
    // PMC ID
    const pmcMatch = url.match(/europepmc\.org\/article\/pmc\/PMC(\d+)/i);
    if (pmcMatch) {
      return { type: 'pmcid', id: `PMC${pmcMatch[1]}`, source: 'europepmc', url };
    }
    return null;
  }

  /** De Gruyter — degruyter.com/document/doi/10.xxxx */
  function detectDeGruyter(url) {
    const match = url.match(/degruyter\.com\/document\/doi\/(10\.\d{4,}\/[^\s?#/]+(?:\/[^\s?#/]+)*)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'degruyter', url };
    }
    return detectDoiFromMeta('degruyter');
  }

  /** Project MUSE — muse.jhu.edu/article/{id} */
  function detectProjectMUSE(url) {
    const metaDoi = detectDoiFromMeta('muse');
    if (metaDoi) return metaDoi;
    const match = url.match(/muse\.jhu\.edu\/article\/(\d+)/);
    if (match) {
      // MUSE DOIs are typically in meta tags; fallback to citation meta
      const cm = detectFromCitationMeta();
      if (cm) { cm.source = 'muse'; return cm; }
    }
    return null;
  }

  /** Emerald Insight — emerald.com/insight/content/doi/10.xxxx */
  function detectEmerald(url) {
    const match = url.match(/emerald\.com\/insight\/content\/doi\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'emerald', url };
    }
    return detectDoiFromMeta('emerald');
  }

  /** Karger — karger.com/journal/article-abstract/doi */
  function detectKarger(url) {
    const r = extractDoiFromPath(url, 'karger');
    if (r) return r;
    return detectDoiFromMeta('karger');
  }

  /** Thieme — thieme-connect.com/products/ejournals/abstract/10.xxxx */
  function detectThieme(url) {
    const match = url.match(/thieme[^/]*\.com\/(?:products\/ejournals\/(?:abstract|html|pdf)|DOI(?:\/DOI)?)\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'thieme', url };
    }
    return detectDoiFromMeta('thieme');
  }

  /** BioOne — bioone.org/journals/.../article/doi */
  function detectBioOne(url) {
    const r = extractDoiFromPath(url, 'bioone');
    if (r) return r;
    // BioOne also uses /doi/abs/10.xxxx
    const match = url.match(/bioone\.org\/doi\/(?:abs|full)\/(10\.\d{4,}\/[^\s?#]+)/);
    if (match) {
      return { type: 'doi', id: cleanDoi(decodeURIComponent(match[1])), source: 'bioone', url };
    }
    return detectDoiFromMeta('bioone');
  }

  /** Scopus — scopus.com/record/display.uri?eid=2-s2.0-{id} */
  function detectScopus(url) {
    const metaDoi = detectDoiFromMeta('scopus');
    if (metaDoi) return metaDoi;
    // Try to get DOI from page content
    const contentDoi = detectDoiFromContent();
    if (contentDoi) {
      contentDoi.source = 'scopus';
      return contentDoi;
    }
    // Scopus EID
    const eidMatch = url.match(/eid=(2-s2\.0-\d+)/);
    if (eidMatch) {
      const titleEl = document.querySelector('h2.title, .documentTitle h2, #recordPageTitle');
      const title = titleEl?.textContent?.trim();
      if (title && title.length > 10) {
        return { type: 'title_search', id: title, source: 'scopus', url, metadata: { title } };
      }
    }
    return null;
  }

  /** arXiv Vanity / ar5iv — rendered arXiv papers preserving the arXiv ID */
  function detectArxivVanity(url) {
    const match = url.match(/(?:arxiv-vanity\.com\/papers|ar5iv\.labs\.arxiv\.org\/abs)\/(\d{4}\.\d{4,5}(?:v\d+)?)/);
    if (match) {
      const id = match[1].replace(/v\d+$/, '');
      return { type: 'arxiv', id, source: 'arxiv_vanity', url };
    }
    return null;
  }

  /** DOAJ — doaj.org/article/{id} */
  function detectDOAJ(url) {
    const metaDoi = detectDoiFromMeta('doaj');
    if (metaDoi) return metaDoi;
    // DOAJ article pages link to DOI
    const contentDoi = detectDoiFromContent();
    if (contentDoi) {
      contentDoi.source = 'doaj';
      return contentDoi;
    }
    return null;
  }

  /** Hindawi — hindawi.com/journals/journal-slug/{id} */
  function detectHindawi(url) {
    // Hindawi is now part of Wiley; old URLs may redirect
    const metaDoi = detectDoiFromMeta('hindawi');
    if (metaDoi) return metaDoi;
    return detectDoiFromMeta('hindawi');
  }

  /** Ingenta Connect — ingentaconnect.com/content/... */
  function detectIngenta(url) {
    const r = extractDoiFromPath(url, 'ingenta');
    if (r) return r;
    return detectDoiFromMeta('ingenta');
  }

  /** Mary Ann Liebert — liebertpub.com/doi/10.xxxx */
  function detectLiebert(url) {
    const r = extractDoiFromPath(url, 'liebert');
    if (r) return r;
    return detectDoiFromMeta('liebert');
  }

  /** Wolters Kluwer / LWW — journals.lww.com/journal/abstract/... */
  function detectLWW(url) {
    const metaDoi = detectDoiFromMeta('lww');
    if (metaDoi) return metaDoi;
    // LWW pages often have DOI in page content
    const contentDoi = detectDoiFromContent();
    if (contentDoi) {
      contentDoi.source = 'lww';
      return contentDoi;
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
   * Get the content attribute from the first matching meta tag
   * @param {string[]} names - List of meta tag name/property values to try
   * @returns {string|null}
   */
  function getMetaContent(names) {
    for (const name of names) {
      // Handle [scheme=...] qualifiers like DC.Identifier[scheme=doi]
      const bracketMatch = name.match(/^([^[]+)\[([^=]+)=([^\]]+)\]$/);
      if (bracketMatch) {
        const [, baseName, attr, val] = bracketMatch;
        const selectors = [
          `meta[name="${baseName}"][${attr}="${val}"]`,
          `meta[name="${baseName.toLowerCase()}"][${attr}="${val}"]`,
        ];
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          const content = el?.getAttribute('content');
          if (content?.trim()) return content.trim();
        }
        continue;
      }

      const selectors = [
        `meta[name="${name}"]`,
        `meta[property="${name}"]`,
        `meta[name="${name.toLowerCase()}"]`,
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        const content = el?.getAttribute('content');
        if (content?.trim()) return content.trim();
      }
    }
    return null;
  }

  /**
   * Get content from all matching meta tags (e.g., multiple citation_author tags)
   * @param {string[]} names - List of meta tag name/property values to try
   * @returns {string[]|null}
   */
  function getAllMetaContent(names) {
    const results = [];
    for (const name of names) {
      document.querySelectorAll(`meta[name="${name}"], meta[property="${name}"]`)
        .forEach(el => {
          const content = el?.getAttribute('content')?.trim();
          if (content) results.push(content);
        });
    }
    return results.length > 0 ? results : null;
  }

  /**
   * Detect paper from JSON-LD / schema.org structured data.
   * Many modern academic publishers embed ScholarlyArticle data in <script type="application/ld+json">.
   * @returns {Object|null}
   */
  function detectFromJsonLd() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        let data = JSON.parse(script.textContent);

        // Handle @graph arrays (some sites wrap items in a graph)
        if (data['@graph'] && Array.isArray(data['@graph'])) {
          data = data['@graph'];
        }

        // Normalize to array
        const items = Array.isArray(data) ? data : [data];

        for (const item of items) {
          const type = item['@type'];
          const types = Array.isArray(type) ? type : [type];
          const scholarlyTypes = [
            'ScholarlyArticle', 'Article', 'TechArticle',
            'MedicalScholarlyArticle', 'Report', 'Thesis',
          ];

          if (!types.some(t => scholarlyTypes.includes(t))) continue;

          // Extract DOI from various locations
          let doi = null;

          // From @id or identifier
          const idField = item['@id'] || '';
          if (idField.includes('doi.org/')) {
            doi = idField.replace(/^https?:\/\/doi\.org\//, '');
          }

          // From identifier field (can be string, object, or array)
          if (!doi && item.identifier) {
            const ids = Array.isArray(item.identifier) ? item.identifier : [item.identifier];
            for (const id of ids) {
              const val = typeof id === 'string' ? id : (id.value || id['@value'] || '');
              if (val.startsWith('10.')) {
                doi = val;
                break;
              }
              const doiMatch = val.match(/doi\.org\/(10\.\d{4,}\/[^\s]+)/);
              if (doiMatch) {
                doi = doiMatch[1];
                break;
              }
            }
          }

          // From sameAs (often contains doi.org URL)
          if (!doi && item.sameAs) {
            const links = Array.isArray(item.sameAs) ? item.sameAs : [item.sameAs];
            for (const link of links) {
              const doiMatch = link.match?.(/doi\.org\/(10\.\d{4,}\/[^\s]+)/);
              if (doiMatch) {
                doi = doiMatch[1];
                break;
              }
            }
          }

          // Extract metadata
          const title = item.name || item.headline;
          let authors = null;
          if (item.author) {
            const authorList = Array.isArray(item.author) ? item.author : [item.author];
            authors = authorList
              .map(a => typeof a === 'string' ? a : (a.name || a.givenName && a.familyName ? `${a.givenName} ${a.familyName}` : null))
              .filter(Boolean);
            if (authors.length === 0) authors = null;
          }

          const metadata = {
            title: title || null,
            authors,
            publicationDate: item.datePublished || item.dateCreated || null,
            journal: item.isPartOf?.name || null,
            abstract: item.description?.slice(0, 1000) || null,
            pdfUrl: null,
          };

          if (doi) {
            return {
              type: 'doi', id: doi, source: 'json_ld',
              url: window.location.href, metadata,
            };
          }

          if (title && title.length > 10) {
            return {
              type: 'title_search', id: title, source: 'json_ld',
              url: window.location.href, metadata,
            };
          }
        }
      } catch {
        // Invalid JSON, skip this script block
      }
    }
    return null;
  }

  /**
   * Detect paper from COinS (ContextObjects in Spans).
   * COinS embeds OpenURL bibliographic data in <span class="Z3988"> elements.
   * Found on library catalogs, Google Scholar, and many academic databases.
   * @returns {Object|null}
   */
  function detectFromCOinS() {
    const spans = document.querySelectorAll('span.Z3988');
    for (const span of spans) {
      const raw = span.getAttribute('title');
      if (!raw) continue;

      // Parse URL-encoded OpenURL key-value pairs
      const params = {};
      for (const part of raw.split('&')) {
        const [key, ...rest] = part.split('=');
        if (key) {
          const val = decodeURIComponent(rest.join('=') || '');
          // Collect multiple values for authors
          if (params[key] && key.startsWith('rft.au')) {
            if (!Array.isArray(params[key])) params[key] = [params[key]];
            params[key].push(val);
          } else {
            params[key] = val;
          }
        }
      }

      // Only process journal articles and similar types
      const genre = params['rft.genre'] || '';
      if (genre && !['article', 'proceeding', 'conference', 'preprint', 'bookitem', 'book'].includes(genre.toLowerCase())) {
        continue;
      }

      // Extract DOI from rft_id (format: info:doi/10.xxx or https://doi.org/10.xxx)
      let doi = null;
      const rftId = params['rft_id'] || '';
      const doiMatch = rftId.match(/(?:info:doi\/|doi\.org\/)(10\.\d{4,}\/[^\s&]+)/);
      if (doiMatch) {
        doi = doiMatch[1];
      }
      // Also check rft.doi
      if (!doi && params['rft.doi']) {
        const cleanDoi = params['rft.doi'].replace(/^https?:\/\/doi\.org\//, '');
        if (cleanDoi.startsWith('10.')) doi = cleanDoi;
      }

      // Extract metadata
      const title = params['rft.atitle'] || params['rft.btitle'] || params['rft.title'] || null;
      let authors = null;
      if (params['rft.aulast']) {
        const lastNames = Array.isArray(params['rft.aulast']) ? params['rft.aulast'] : [params['rft.aulast']];
        const firstNames = Array.isArray(params['rft.aufirst']) ? params['rft.aufirst'] : [params['rft.aufirst'] || ''];
        authors = lastNames.map((last, i) => {
          const first = firstNames[i] || '';
          return first ? `${first} ${last}` : last;
        });
      } else if (params['rft.au']) {
        authors = Array.isArray(params['rft.au']) ? params['rft.au'] : [params['rft.au']];
      }

      const metadata = {
        title,
        authors,
        publicationDate: params['rft.date'] || null,
        journal: params['rft.jtitle'] || params['rft.stitle'] || null,
        volume: params['rft.volume'] || null,
        issue: params['rft.issue'] || null,
        pages: params['rft.spage'] ? `${params['rft.spage']}${params['rft.epage'] ? '-' + params['rft.epage'] : ''}` : null,
        isbn: params['rft.isbn'] || null,
        issn: params['rft.issn'] || params['rft.eissn'] || null,
      };

      if (doi) {
        return {
          type: 'doi', id: doi, source: 'coins',
          url: window.location.href, metadata,
        };
      }

      if (title && title.length > 10) {
        return {
          type: 'title_search', id: title, source: 'coins',
          url: window.location.href, metadata,
        };
      }
    }
    return null;
  }

  /**
   * Detect paper from generic citation meta tags (Highwire, Dublin Core, PRISM, etc.)
   * This is a broad fallback that works on most academic publisher sites.
   * @returns {Object|null}
   */
  function detectFromCitationMeta() {
    // DOI
    const rawDoi = getMetaContent([
      'citation_doi', 'DC.Identifier[scheme=doi]', 'DC.identifier[scheme=doi]',
      'prism.doi', 'doi', 'DOI',
    ]);

    // arXiv ID
    let arxivId = getMetaContent(['citation_arxiv_id']);
    if (!arxivId) {
      const dcId = getMetaContent(['DC.Identifier', 'DC.identifier']);
      if (dcId) {
        const arxivMatch = dcId.match(/\d{4}\.\d{4,5}/);
        if (arxivMatch) arxivId = arxivMatch[0];
      }
    }

    // PMID
    const pmid = getMetaContent(['citation_pmid']);

    // Metadata (always collect for enrichment)
    const title = getMetaContent(['citation_title', 'DC.Title', 'DC.title', 'og:title']);
    const authors = getAllMetaContent(['citation_author', 'DC.Creator', 'DC.creator']);
    const date = getMetaContent([
      'citation_publication_date', 'citation_date', 'citation_online_date',
      'DC.Date', 'DC.date', 'prism.publicationDate',
    ]);
    const journal = getMetaContent(['citation_journal_title', 'citation_conference_title', 'prism.publicationName', 'DC.Source']);
    const pdfUrl = getMetaContent(['citation_pdf_url']);

    // Extended metadata fields (Zotero-inspired)
    const volume = getMetaContent(['citation_volume', 'prism.volume']);
    const issue = getMetaContent(['citation_issue', 'prism.number']);
    const firstPage = getMetaContent(['citation_firstpage', 'prism.startingPage']);
    const lastPage = getMetaContent(['citation_lastpage', 'prism.endingPage']);
    const pages = firstPage ? `${firstPage}${lastPage ? '-' + lastPage : ''}` : null;
    const isbn = getMetaContent(['citation_isbn']);
    const issn = getMetaContent(['citation_issn', 'prism.issn', 'prism.eIssn']);
    const abstract = getMetaContent(['citation_abstract', 'DC.Description', 'DC.description', 'description']);
    const keywords = getAllMetaContent(['citation_keywords', 'DC.Subject', 'DC.subject']);
    const conference = getMetaContent(['citation_conference_title']);
    const language = getMetaContent(['citation_language', 'DC.Language', 'DC.language']);

    const metadata = {
      title, authors, publicationDate: date, journal, pdfUrl,
      volume, issue, pages, isbn, issn,
      abstract: abstract?.slice(0, 1000) || null,
      keywords, conference, language,
    };

    // Return based on priority: DOI > arXiv > PMID > title-only
    if (rawDoi) {
      const cleanDoi = rawDoi.replace(/^https?:\/\/doi\.org\//, '').replace(/^doi:?\s*/i, '');
      if (cleanDoi.startsWith('10.')) {
        return {
          type: 'doi', id: cleanDoi, source: 'citation_meta',
          url: window.location.href, metadata,
        };
      }
    }

    if (arxivId) {
      return {
        type: 'arxiv', id: arxivId.replace(/v\d+$/, ''), source: 'citation_meta',
        url: window.location.href, metadata,
      };
    }

    if (pmid) {
      return {
        type: 'pmid', id: pmid, source: 'citation_meta',
        url: window.location.href, metadata,
      };
    }

    // Title-only: let the popup do an OpenAlex text search
    if (title && title.length > 10) {
      return {
        type: 'title_search', id: title, source: 'citation_meta',
        url: window.location.href, metadata,
      };
    }

    return null;
  }

  /**
   * Last-resort fallback: extract title from the page heading or document.title,
   * but only if the page shows strong academic signals to avoid false positives.
   * @returns {Object|null}
   */
  function detectFromPageTitle() {
    const url = window.location.href;
    const hostname = window.location.hostname;
    const pageText = document.body?.innerText || '';

    // Check for academic signals before trusting the page title
    const academicHostSignals = [
      /\.edu\b/, /\.ac\./, /\.gov\b/,
      /ieee\.org/, /acm\.org/, /springer/, /elsevier/,
      /proceedings/, /conference/, /journal/, /academic/,
      /research/, /scholar/, /paper/, /science/,
      /openreview/, /neurips/, /nips\.cc/, /icml/, /iclr/,
      /cvpr/, /iccv/, /eccv/, /aaai/, /ijcai/,
      /aclweb/, /anthology/, /mlr\.press/,
    ];
    const hasAcademicHost = academicHostSignals.some(p => p.test(hostname) || p.test(url));

    // Check page content for academic signals
    const academicContentSignals = [
      /\babstract\b/i, /\breferences\b/i, /\bcitation\b/i,
      /\bproceedings\b/i, /\bconference\b/i, /\bjournal\b/i,
      /\barxiv\b/i, /\bdoi\b/i, /\bpdf\b/i,
      /\bauthors?\b/i, /\bet al\b/i,
    ];
    const contentSignalCount = academicContentSignals.filter(p => p.test(pageText.slice(0, 5000))).length;

    // Check for PDF links on the page (strong signal)
    const hasPdfLink = document.querySelector('a[href$=".pdf"], a[href*="/pdf"]') !== null;

    // Require at least: academic host OR (3+ content signals AND a PDF link)
    if (!hasAcademicHost && !(contentSignalCount >= 3 && hasPdfLink)) {
      return null;
    }

    // Extract title: prefer <h1>, then og:title, then document.title
    let title = null;
    const h1 = document.querySelector('h1');
    if (h1) {
      title = h1.textContent?.trim();
    }
    if (!title || title.length < 10) {
      const ogTitle = document.querySelector('meta[property="og:title"]');
      title = ogTitle?.getAttribute('content')?.trim();
    }
    if (!title || title.length < 10) {
      title = document.title?.trim();
    }

    // Clean common title suffixes (site names, separators)
    if (title) {
      title = title
        .replace(/\s*[|–—-]\s*(proceedings|paper|pdf|conference|journal|arxiv|open\s*access).*/i, '')
        .replace(/\s*[|–—-]\s*[^|–—-]{0,30}$/, '') // remove short trailing site name
        .trim();
    }

    // Reject titles that are obviously site names, not paper titles
    const titleBlocklist = [
      /^ieee xplore/i, /^scopus/i, /^web of science/i, /^google scholar/i,
      /^springer/i, /^wiley online/i, /^sciencedirect/i, /^pubmed/i,
      /^jstor/i, /^researchgate/i, /^academia\.edu/i, /^semantic scholar/i,
      /^full.?text/i, /^pdf viewer/i, /^document/i, /^untitled/i,
    ];
    if (title && titleBlocklist.some(p => p.test(title))) {
      return null;
    }

    if (title && title.length > 10 && title.length < 300) {
      return {
        type: 'title_search', id: title, source: 'page_title',
        url, metadata: { title },
      };
    }

    return null;
  }

  /**
   * Get additional metadata from the page.
   * Collects from Highwire meta tags, Dublin Core, page structure, and DOM elements.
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

    // Journal / venue
    const journalMeta = document.querySelector('meta[name="citation_journal_title"], meta[name="citation_conference_title"], meta[name="prism.publicationName"]');
    if (journalMeta && journalMeta.getAttribute('content')) {
      metadata.journal = journalMeta.getAttribute('content');
    }

    // PDF URL
    const pdfMeta = document.querySelector('meta[name="citation_pdf_url"]');
    if (pdfMeta && pdfMeta.getAttribute('content')) {
      metadata.pdfUrl = pdfMeta.getAttribute('content');
    }

    // Volume / Issue / Pages
    const volMeta = document.querySelector('meta[name="citation_volume"], meta[name="prism.volume"]');
    if (volMeta && volMeta.getAttribute('content')) metadata.volume = volMeta.getAttribute('content');
    const issueMeta = document.querySelector('meta[name="citation_issue"], meta[name="prism.number"]');
    if (issueMeta && issueMeta.getAttribute('content')) metadata.issue = issueMeta.getAttribute('content');
    const fpMeta = document.querySelector('meta[name="citation_firstpage"], meta[name="prism.startingPage"]');
    const lpMeta = document.querySelector('meta[name="citation_lastpage"], meta[name="prism.endingPage"]');
    if (fpMeta && fpMeta.getAttribute('content')) {
      metadata.pages = fpMeta.getAttribute('content') + (lpMeta?.getAttribute('content') ? '-' + lpMeta.getAttribute('content') : '');
    }

    // Abstract - try meta tags first, then page structure
    const abstractMeta = document.querySelector('meta[name="citation_abstract"], meta[name="DC.Description"], meta[name="DC.description"]');
    if (abstractMeta && abstractMeta.getAttribute('content')) {
      metadata.abstract = abstractMeta.getAttribute('content').slice(0, 1000);
    } else {
      const abstractEl = document.querySelector('.abstract, blockquote.abstract, #abs, [class*="abstract"]');
      if (abstractEl) {
        metadata.abstract = abstractEl.textContent.replace(/^Abstract[:\s]*/i, '').trim().slice(0, 1000);
      } else {
        // Fallback: og:description on academic sites often contains the abstract
        const ogDesc = document.querySelector('meta[property="og:description"]');
        const desc = ogDesc?.getAttribute('content')?.trim();
        if (desc && desc.length > 50) {
          metadata.abstract = desc.slice(0, 1000);
        }
      }
    }

    // Keywords
    const kwMetas = document.querySelectorAll('meta[name="citation_keywords"], meta[name="DC.Subject"], meta[name="DC.subject"]');
    if (kwMetas.length > 0) {
      const kw = [];
      kwMetas.forEach(m => {
        const content = m.getAttribute('content')?.trim();
        if (content) {
          // Keywords may be semicolon or comma separated in a single tag
          content.split(/[;,]/).forEach(k => {
            const trimmed = k.trim();
            if (trimmed) kw.push(trimmed);
          });
        }
      });
      if (kw.length > 0) metadata.keywords = kw;
    }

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

    // Store paper info for popup to retrieve (may fail on PDF pages)
    try {
      if (paperInfo) {
        chrome.storage.session.set({ currentPaper: paperInfo });
      } else {
        chrome.storage.session.remove('currentPaper');
      }
    } catch { /* storage not available in PDF viewer context */ }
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
