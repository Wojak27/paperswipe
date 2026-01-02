
/**
 * Normalizes PDF URLs to ensure they point to the full PDF content.
 * Handles bioRxiv/medRxiv specific formatting where the API often returns
 * the landing page URL instead of the direct PDF link.
 */
export function normalizePdfUrl(url: string | null | undefined): string {
    if (!url) return '';

    let normalized = url.trim();

    try {
        const urlObj = new URL(normalized);

        // BioRxiv / Medrxiv
        // Example: https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1?rss=1
        // Target:  https://www.biorxiv.org/content/10.1101/2023.12.05.570123v1.full.pdf?rss=1
        if (urlObj.hostname.includes('biorxiv.org') || urlObj.hostname.includes('medrxiv.org')) {
            // Check if pathname ends with .pdf
            if (!urlObj.pathname.endsWith('.pdf')) {
                urlObj.pathname += '.full.pdf';
                return urlObj.toString();
            }
        }

        // Wiley Online Library
        // Example: https://onlinelibrary.wiley.com/doi/full/10.1002/hbm.70442
        // Target:  https://onlinelibrary.wiley.com/doi/pdfdirect/10.1002/hbm.70442
        if (urlObj.hostname.includes('onlinelibrary.wiley.com')) {
            // Replace /full/, /abs/, /epdf/ with /pdfdirect/
            urlObj.pathname = urlObj.pathname.replace(/\/doi\/(full|abs|epdf)\//, '/doi/pdfdirect/');
            // Ensure even plain /doi/10.1002/... gets converted if it's meant to be a PDF
            if (!urlObj.pathname.includes('/pdfdirect/') && !urlObj.pathname.includes('/pdf/')) {
                // Heuristic: valid DOI path usually starts with /doi/
                if (urlObj.pathname.startsWith('/doi/')) {
                    urlObj.pathname = urlObj.pathname.replace('/doi/', '/doi/pdfdirect/');
                }
            }
            return urlObj.toString();
        }

        // arXiv
        // Example: https://arxiv.org/abs/2312.12345
        // Target:  https://arxiv.org/pdf/2312.12345.pdf
        if (urlObj.hostname.includes('arxiv.org')) {
            // Replace /abs/ with /pdf/
            urlObj.pathname = urlObj.pathname.replace('/abs/', '/pdf/');

            // Ensure it ends with .pdf
            if (!urlObj.pathname.endsWith('.pdf')) {
                urlObj.pathname += '.pdf';
            }
            return urlObj.toString();
        }

        // Nature
        // Example: https://www.nature.com/articles/s41598-025-29091-2
        // Target:  https://www.nature.com/articles/s41598-025-29091-2.pdf
        if (urlObj.hostname.includes('nature.com') && urlObj.pathname.includes('/articles/')) {
            if (!urlObj.pathname.endsWith('.pdf')) {
                urlObj.pathname += '.pdf';
            }
            return urlObj.toString();
        }

    } catch (e) {
        // If URL parsing fails, return original
        console.warn('[url-normalizer] Failed to parse URL:', url);
        return normalized;
    }

    return normalized;
}
