
import { fetchByDoi, fetchByArxivId, fetchRecent } from '../lib/openalex';

async function test() {
    console.log('--- Testing fetchRecent (General API Health) ---');
    try {
        const recent = await fetchRecent(1, 1);
        console.log(`Recent papers fetched: ${recent.length}`);
        if (recent.length > 0) console.log('Sample title:', recent[0].title);
    } catch (e) { console.error('Recent fetch failed:', e); }

    console.log('\n--- Testing Science Paper (Paywalled) ---');
    // "A global inventory of small lakes", Science, 2022
    const scienceDoi = '10.1126/science.abo6241';
    try {
        const sciencePaper = await fetchByDoi(scienceDoi);
        if (sciencePaper === null) {
            console.log('✅ PASS: Science paper returned null (blocked).');
        } else {
            console.log('❌ FAIL: Science paper returned:', sciencePaper.title);
            console.log('PDF URL:', sciencePaper.pdf_url);
        }
    } catch (e) { console.error('Science fetch error:', e); }

    console.log('\n--- Testing arXiv Paper (Open Access) ---');
    // "Attention Is All You Need"
    const arxivDoi = '10.48550/arXiv.1706.03762';
    try {
        const arxivPaper = await fetchByDoi(arxivDoi);
        if (arxivPaper && arxivPaper.pdf_url) {
            console.log('✅ PASS: arXiv paper returned with PDF:', arxivPaper.pdf_url);
        } else {
            console.log('❌ FAIL: arXiv paper failed (returned null or no PDF).');
            if (arxivPaper) console.log('DEBUG: Paper found but no PDF. Venue:', arxivPaper.venue);
            else console.log('DEBUG: fetchByDoi returned null/error');
        }
    } catch (e) { console.error('arXiv fetch error:', e); }

    console.log('\n--- Testing fetchByArxivId directly ---');
    try {
        const arxivDirect = await fetchByArxivId('1706.03762');
        console.log('Direct arXiv fetch result:', arxivDirect ? 'Found' : 'Null');
        if (arxivDirect) console.log('PDF:', arxivDirect.pdf_url);
    } catch (e) { console.error('Direct arXiv fetch error:', e); }
}

test();
