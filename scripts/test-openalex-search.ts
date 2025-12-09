
import { searchByKeyword } from '../lib/openalex';

// Mock process.env if needed
process.env.OPENALEX_EMAIL = 'noreply@paperswipe.co';

async function main() {
    console.log('Testing OpenAlex search...');
    try {
        const query = 'convolutional neural networks CNN';
        console.log(`Searching for: "${query}"`);

        const papers = await searchByKeyword(query);

        console.log(`Found ${papers.length} papers`);

        if (papers.length > 0) {
            console.log('First paper:', papers[0].title);
            console.log('First paper ID:', papers[0].id);
        } else {
            console.error('No papers found! Fix failed.');
            process.exit(1);
        }

    } catch (error) {
        console.error('Search failed:', error);
        process.exit(1);
    }
}

main();
