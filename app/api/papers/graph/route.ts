import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
// import { kMeans, Vector } from '@/lib/clustering'; // Unused

export async function GET(request: NextRequest) {
    const supabase = await createClient();

    // 1. Fetch recent papers (nodes)
    // Limit to 200 for performance (graph gets messy with more)
    const { data: papers, error } = await supabase
        .from('papers')
        .select('id, title, authors, categories, published_at')
        .order('published_at', { ascending: false })
        .limit(200);

    if (error || !papers) {
        return NextResponse.json({ nodes: [], links: [] });
    }

    // 2. Fetch embeddings for these papers to calculate similarity links
    const { data: embeddings } = await supabase
        .from('paper_embeddings')
        .select('paper_id, embedding')
        .in('paper_id', papers.map(p => p.id));

    // Create nodes
    const nodes = papers.map(p => ({
        id: p.id,
        name: p.title,
        val: 1, // Default size
        color: getColorForCategory(p.categories?.[0] || 'other'),
        inProject: true, // Reuse existing component prop
        publishedAt: p.published_at,
        authors: p.authors, // Extra data
        type: 'paper'
    }));

    // Create similarity links
    const links: any[] = [];
    const embeddingMap = new Map(embeddings?.map(e => [e.paper_id, e.embedding]));

    // Simple cosine similarity threshold
    // We can lower it slightly if we want more connections, or keep it high for strong signal
    const THRESHOLD = 0.82;

    // Only compare if we have embeddings
    if (embeddingMap.size > 0) {
        for (let i = 0; i < papers.length; i++) {
            const p1 = papers[i];
            const e1 = embeddingMap.get(p1.id);
            if (!e1) continue;

            const v1 = JSON.parse(e1);

            // Check against others (only j > i to avoid duplicates)
            for (let j = i + 1; j < papers.length; j++) {
                const p2 = papers[j];
                const e2 = embeddingMap.get(p2.id);
                if (!e2) continue;

                const v2 = JSON.parse(e2);

                // Cosine similarity
                const sim = cosineSimilarity(v1, v2);

                if (sim > THRESHOLD) {
                    links.push({
                        source: p1.id,
                        target: p2.id,
                        value: (sim - THRESHOLD) * 10, // Weight by strength (visual thickness)
                        similarity: sim // Raw similarity for distance calc
                    });
                }
            }
        }
    }

    return NextResponse.json({ nodes, links });
}

// --- Helpers ---

function cosineSimilarity(a: number[], b: number[]) {
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function getColorForCategory(cat: string): string {
    if (cat.startsWith('cs.')) return '#3b82f6'; // Blue
    if (cat.startsWith('math.')) return '#ef4444'; // Red
    if (cat.startsWith('phys') || cat.startsWith('astro')) return '#8b5cf6'; // Purple
    if (cat.startsWith('q-bio')) return '#10b981'; // Green
    if (cat.startsWith('stat')) return '#f59e0b'; // Amber
    return '#6b7280'; // Grey
}
