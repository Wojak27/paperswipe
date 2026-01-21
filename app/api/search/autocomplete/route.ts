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

// Extended suggestion type with works count for display
interface Suggestion {
    id: string;
    label: string;
    type: 'author' | 'topic' | 'keyword' | 'work' | 'source' | 'institution';
    hint?: string;
    stats?: string;
    worksCount?: number;
}

// Supported entity types and their OpenAlex endpoints
const ENTITY_ENDPOINTS = {
    topics: { type: 'topic' as const, url: 'autocomplete/topics', priority: 0 },
    authors: { type: 'author' as const, url: 'autocomplete/authors', priority: 1 },
    sources: { type: 'source' as const, url: 'autocomplete/sources', priority: 2 },
    institutions: { type: 'institution' as const, url: 'autocomplete/institutions', priority: 3 },
    works: { type: 'work' as const, url: 'autocomplete/works', priority: 4 },
};

type EntityKey = keyof typeof ENTITY_ENDPOINTS;

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');
    // Default to all entity types except works (papers are less useful in autocomplete)
    const typesParam = searchParams.get('types') || 'topics,authors,sources,institutions';

    if (!query || query.length < 2) {
        return NextResponse.json({ suggestions: [] });
    }

    const requestedTypes = typesParam.split(',').filter(t => t in ENTITY_ENDPOINTS) as EntityKey[];
    const suggestions: Suggestion[] = [];

    // Email for OpenAlex politeness (higher rate limits)
    const email = process.env.OPENALEX_EMAIL || 'noreply@paperswipe.co';

    try {
        const promises = requestedTypes.map(entityKey => {
            const endpoint = ENTITY_ENDPOINTS[entityKey];
            return fetch(`https://api.openalex.org/${endpoint.url}?q=${encodeURIComponent(query)}&mailto=${email}`)
                .then(res => res.json())
                .then(data => ({
                    type: endpoint.type,
                    priority: endpoint.priority,
                    results: data.results || []
                }))
                .catch(err => {
                    console.error(`Error fetching ${entityKey}:`, err);
                    return { type: endpoint.type, priority: endpoint.priority, results: [] };
                });
        });

        const results = await Promise.all(promises);

        // Sort groups by priority (topics first, then authors, sources, institutions, works)
        results.sort((a, b) => a.priority - b.priority);

        // Process and merge results
        for (const group of results) {
            const type = group.type;

            // Sort items by works_count (popularity) to prioritize "what user might like"
            const sortedItems = (group.results as AutocompleteResult[]).sort((a, b) =>
                (b.works_count || 0) - (a.works_count || 0)
            );

            // Limit to top 2 per category to keep dropdown concise
            const items = sortedItems
                .slice(0, 2)
                .map(item => ({
                    id: item.id.replace('https://openalex.org/', ''), // Store as short ID (e.g., A123, T456, S789, I012)
                    label: item.display_name,
                    type,
                    hint: item.hint || undefined,
                    stats: formatStats(item.works_count, item.cited_by_count),
                    worksCount: item.works_count,
                }));

            suggestions.push(...items);
        }

        return NextResponse.json({ suggestions });

    } catch (error) {
        console.error('Autocomplete error:', error);
        return NextResponse.json({ suggestions: [] }, { status: 500 });
    }
}

function formatStats(works?: number, cited?: number): string {
    if (!works) return '';
    const worksStr = formatNumber(works);
    const citedStr = cited ? formatNumber(cited) : '0';
    return `${worksStr} papers`;
}

function formatNumber(num: number): string {
    if (num >= 1000000) {
        return `${(num / 1000000).toFixed(1)}M`;
    }
    if (num >= 1000) {
        return `${(num / 1000).toFixed(1)}k`;
    }
    return num.toString();
}
