
import { normalizeArxivId } from '../lib/ids';

async function debug() {
    const title = "Attention Is All You Need";
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(title)}&per_page=1`;

    console.log(`Fetching: ${url}`);
    const res = await fetch(url);
    const data = await res.json();

    if (data.results && data.results.length > 0) {
        console.log(`Found ${data.results.length} results.`);
        const first = data.results[0];
        console.log('Title:', first.title);
        console.log('ID:', first.id);
        console.log('DOI:', first.doi);
        console.log('IDs:', first.ids);
        console.log('First Result open_access:', JSON.stringify(first.open_access, null, 2));

    } else {
        console.log('No results found.');
    }
}

debug();
