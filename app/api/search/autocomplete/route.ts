import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'edge';

interface AutocompleteResult {
    id: string;
    display_name: string;
    entity_type: string;
    hint?: string;
    works_count?: number;
    cited_by_count?: number;
}

interface Suggestion {
    id: string;
    label: string;
    type: 'author' | 'topic' | 'keyword' | 'work';
    hint?: string;
    stats?: string;
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');
    const typesParam = searchParams.get('types') || 'authors,topics,works';

    if (!query || query.length < 2) {
        return NextResponse.json({ suggestions: [] });
    }

    const types = typesParam.split(',').filter(t => ['authors', 'topics', 'works'].includes(t));
    const suggestions: Suggestion[] = [];
    const validTypes = new Set(types);

    // Email for OpenAlex politeness
    const email = process.env.OPENALEX_EMAIL || 'noreply@paperswipe.co';

    try {
        const promises = [];

        // Fetch Authors
        if (validTypes.has('authors')) {
            promises.push(
                fetch(`https://api.openalex.org/autocomplete/authors?q=${encodeURIComponent(query)}&mailto=${email}`)
                    .then(res => res.json())
                    .then(data => ({ type: 'author', results: data.results || [] }))
                    .catch(err => {
                        console.error('Error fetching authors:', err);
                        return { type: 'author', results: [] };
                    })
            );
        }

        // Fetch Topics
        if (validTypes.has('topics')) {
            promises.push(
                fetch(`https://api.openalex.org/autocomplete/topics?q=${encodeURIComponent(query)}&mailto=${email}`)
                    .then(res => res.json())
                    .then(data => ({ type: 'topic', results: data.results || [] }))
                    .catch(err => {
                        console.error('Error fetching topics:', err);
                        return { type: 'topic', results: [] };
                    })
            );
        }

        // Fetch Works (Papers)
        if (validTypes.has('works')) {
            promises.push(
                fetch(`https://api.openalex.org/autocomplete/works?q=${encodeURIComponent(query)}&mailto=${email}`)
                    .then(res => res.json())
                    .then(data => ({ type: 'work', results: data.results || [] }))
                    .catch(err => {
                        console.error('Error fetching works:', err);
                        return { type: 'work', results: [] };
                    })
            );
        }

        const results = await Promise.all(promises);

        // Define priority order: topics > authors > works
        const typePriority = { 'topic': 0, 'author': 1, 'work': 2 };

        // Sort groups by priority
        results.sort((a, b) => {
            const typeA = a.type as 'topic' | 'author' | 'work';
            const typeB = b.type as 'topic' | 'author' | 'work';
            return typePriority[typeA] - typePriority[typeB];
        });

        // Process and merge results
        for (const group of results) {
            const type = group.type as 'author' | 'topic' | 'work';

            // Sort items by works_count (popularity) to prioritize "what user might like"
            const sortedItems = (group.results as AutocompleteResult[]).sort((a, b) =>
                (b.works_count || 0) - (a.works_count || 0)
            );

            const items = sortedItems
                .slice(0, 3) // Limit to top 3 per category to keep it concise
                .map(item => ({
                    id: item.id.replace('https://openalex.org/', ''), // Store as ID (e.g., A123, T456)
                    label: item.display_name,
                    type,
                    hint: item.hint || undefined,
                    stats: formatStats(item.works_count, item.cited_by_count),
                }));

            suggestions.push(...items);
        }

        // Always add the keyword fallback if it doesn't match exactly
        const hasExactMatch = suggestions.some(s => s.label.toLowerCase() === query.toLowerCase());
        if (!hasExactMatch) {
            // We can choose to return a "Search for 'query'" suggestion or handle it on the client.
            // For now, let's just return the entities. The client will handle "Keyword: X" creation.
        }

        return NextResponse.json({ suggestions });

    } catch (error) {
        console.error('Autocomplete error:', error);
        return NextResponse.json({ suggestions: [] }, { status: 500 });
    }
}

function formatStats(works?: number, cited?: number): string {
    if (!works) return '';
    const worksStr = works > 1000 ? `${(works / 1000).toFixed(1)}k` : works.toString();
    const citedStr = cited ? (cited > 1000 ? `${(cited / 1000).toFixed(1)}k` : cited.toString()) : '0';
    return `${worksStr} works, ${citedStr} cites`;
}
