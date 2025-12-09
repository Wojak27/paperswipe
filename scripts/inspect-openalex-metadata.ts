
import { searchByKeyword } from '../lib/openalex';

async function main() {
    console.log('Fetching a paper from OpenAlex to inspect metadata...');
    // We'll search for something common to get a good result
    const results = await searchByKeyword('convolutional neural networks', 1);

    if (results.length > 0) {
        console.log('--- Raw OpenAlex Paper Metadata ---');
        console.log(JSON.stringify(results[0], null, 2));
        console.log('-----------------------------------');
    } else {
        console.log('No papers found.');
    }
}

main().catch(console.error);
