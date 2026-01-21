import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
// import { kMeans, Vector } from '@/lib/clustering'; // Unused

export async function GET(request: NextRequest) {
    const supabase = await createClient();

    // 1. Fetch recent works (nodes)
    // Limit to 200 for performance (graph gets messy with more)
    const { data: works, error } = await supabase
        .from('works')
        .select('id, title, publication_date, openalex_data')
        .order('publication_date', { ascending: false })
        .limit(200);

    if (error || !works) {
        return NextResponse.json({ nodes: [], links: [] });
    }

    // 2. Fetch embeddings for these works to calculate similarity links
    const { data: embeddings } = await supabase
        .from('work_embeddings')
        .select('work_id, embedding')
        .in('work_id', works.map(w => w.id));

    // Create nodes - extract authors and topics from openalex_data
    const nodes = works.map(w => {
        const openalexData = w.openalex_data as any;
        const authors = openalexData?.authorships?.map((a: any) => a.author?.display_name).filter(Boolean) || [];
        const topics = openalexData?.topics?.map((t: any) => t.display_name) || [];
        const firstTopic = topics[0] || 'other';

        return {
            id: w.id,
            name: w.title,
            val: 1, // Default size
            color: getColorForTopic(firstTopic),
            inProject: true, // Reuse existing component prop
            publishedAt: w.publication_date,
            authors: authors, // Extra data
            type: 'paper'
        };
    });

    // Create similarity links
    const links: any[] = [];
    const embeddingMap = new Map(embeddings?.map(e => [e.work_id, e.embedding]));

    // Simple cosine similarity threshold
    // We can lower it slightly if we want more connections, or keep it high for strong signal
    const THRESHOLD = 0.82;

    // Only compare if we have embeddings
    if (embeddingMap.size > 0) {
        for (let i = 0; i < works.length; i++) {
            const w1 = works[i];
            const e1 = embeddingMap.get(w1.id);
            if (!e1) continue;

            const v1 = JSON.parse(e1);

            // Check against others (only j > i to avoid duplicates)
            for (let j = i + 1; j < works.length; j++) {
                const w2 = works[j];
                const e2 = embeddingMap.get(w2.id);
                if (!e2) continue;

                const v2 = JSON.parse(e2);

                // Cosine similarity
                const sim = cosineSimilarity(v1, v2);

                if (sim > THRESHOLD) {
                    links.push({
                        source: w1.id,
                        target: w2.id,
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

function getColorForTopic(topic: string): string {
    const topicLower = topic.toLowerCase();
    if (topicLower.includes('computer') || topicLower.includes('artificial intelligence') || topicLower.includes('machine learning')) return '#3b82f6'; // Blue
    if (topicLower.includes('math') || topicLower.includes('algebra') || topicLower.includes('geometry')) return '#ef4444'; // Red
    if (topicLower.includes('physic') || topicLower.includes('astro') || topicLower.includes('quantum')) return '#8b5cf6'; // Purple
    if (topicLower.includes('bio') || topicLower.includes('life science') || topicLower.includes('medicine')) return '#10b981'; // Green
    if (topicLower.includes('statistic') || topicLower.includes('data')) return '#f59e0b'; // Amber
    return '#6b7280'; // Grey
}
