
/**
 * Normalizes PDF URLs to ensure they point to the full PDF content.
 * Handles bioRxiv/medRxiv specific formatting where the API often returns
 * the landing page URL instead of the direct PDF link.
 */
export function normalizePdfUrl(url: string | null | undefined): string {
    if (!url) return '';

    const normalized = url.trim();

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

        // PMC (PubMed Central)
        // Example: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC2150930/
        // Target:  https://pmc.ncbi.nlm.nih.gov/articles/PMC2150930/pdf/
        if (urlObj.hostname.includes('ncbi.nlm.nih.gov') && urlObj.pathname.includes('/pmc/articles/')) {
            // Extract PMC ID and construct direct PDF URL
            const pmcMatch = urlObj.pathname.match(/\/pmc\/articles\/(PMC\d+)/);
            if (pmcMatch) {
                return `https://pmc.ncbi.nlm.nih.gov/articles/${pmcMatch[1]}/pdf/`;
            }
        }

        // PLOS (all journals: plosone, plosbiology, plosmed, etc.)
        // Example: https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0251194
        // Target:  https://journals.plos.org/plosone/article/file?id=10.1371/journal.pone.0251194&type=printable
        if (urlObj.hostname.includes('plos.org') && urlObj.pathname.includes('/article')) {
            // Handle article page URLs
            if (urlObj.pathname.endsWith('/article') && urlObj.searchParams.has('id')) {
                const doi = urlObj.searchParams.get('id');
                const journalPath = urlObj.pathname.replace('/article', '');
                return `https://journals.plos.org${journalPath}/article/file?id=${doi}&type=printable`;
            }
        }

        // Frontiers
        // Example: https://www.frontiersin.org/articles/10.3389/fnins.2024.123456/full
        // Target:  https://www.frontiersin.org/articles/10.3389/fnins.2024.123456/pdf
        if (urlObj.hostname.includes('frontiersin.org') && urlObj.pathname.includes('/articles/')) {
            // Remove /full or /abstract suffix and add /pdf
            let pdfPath = urlObj.pathname.replace(/\/(full|abstract)$/, '');
            if (!pdfPath.endsWith('/pdf')) {
                pdfPath += '/pdf';
            }
            urlObj.pathname = pdfPath;
            urlObj.search = ''; // Remove query params
            return urlObj.toString();
        }

        // MDPI
        // Example: https://www.mdpi.com/2073-4409/12/5/789
        // Target:  https://www.mdpi.com/2073-4409/12/5/789/pdf
        if (urlObj.hostname === 'www.mdpi.com' && /^\/\d{4}-\d{4}\//.test(urlObj.pathname)) {
            if (!urlObj.pathname.endsWith('/pdf')) {
                urlObj.pathname += '/pdf';
            }
            return urlObj.toString();
        }

        // Springer / SpringerOpen
        // Example: https://link.springer.com/article/10.1007/s00018-024-05123-4
        // Target:  https://link.springer.com/content/pdf/10.1007/s00018-024-05123-4.pdf
        if (urlObj.hostname === 'link.springer.com' && urlObj.pathname.startsWith('/article/')) {
            const doi = urlObj.pathname.replace('/article/', '');
            return `https://link.springer.com/content/pdf/${doi}.pdf`;
        }

        // PeerJ
        // Example: https://peerj.com/articles/12345
        // Target:  https://peerj.com/articles/12345.pdf
        if (urlObj.hostname === 'peerj.com' && urlObj.pathname.startsWith('/articles/')) {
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
