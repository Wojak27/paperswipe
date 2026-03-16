import { GoogleGenAI } from '@google/genai';

export interface WebSource {
  title: string;
  url: string;
}

export interface ResearchResult {
  research: string;
  sources: WebSource[];
}

/**
 * Resolve a Google grounding redirect URL to the real destination URL.
 * These look like: https://vertexaisearch.cloud.google.com/grounding-api-redirect/...
 * We follow the 302 redirect to get the actual URL.
 */
async function resolveRedirectUrl(url: string): Promise<string> {
  if (!url.includes('vertexaisearch.cloud.google.com/grounding-api-redirect')) {
    return url;
  }

  try {
    const response = await fetch(url, { method: 'HEAD', redirect: 'manual' });
    const location = response.headers.get('location');
    if (location) {
      return location;
    }
  } catch {
    // Fall back to original URL if resolution fails
  }
  return url;
}

/**
 * Resolve all Google grounding redirect URLs in a list of sources.
 * Runs in parallel with a concurrency limit.
 */
async function resolveSourceUrls(sources: WebSource[]): Promise<WebSource[]> {
  const BATCH_SIZE = 5;
  const resolved: WebSource[] = [];

  for (let i = 0; i < sources.length; i += BATCH_SIZE) {
    const batch = sources.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (source) => ({
        title: source.title,
        url: await resolveRedirectUrl(source.url),
      })),
    );
    resolved.push(...results);
  }

  return resolved;
}

/**
 * Research a topic using Gemini with Google Search grounding.
 * Returns a research brief with source URLs for citation.
 * Google grounding redirect URLs are resolved to real destination URLs.
 */
export async function researchTopic(keyword: string, outline?: string): Promise<ResearchResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('[WebResearch] No GEMINI_API_KEY configured, skipping research');
    return { research: '', sources: [] };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const outlineContext = outline
      ? `\n\nThe article will cover these sections:\n${outline}`
      : '';

    const prompt = `Research the following topic thoroughly for a blog article: "${keyword}"${outlineContext}

Provide a comprehensive research brief including:
1. Key facts, statistics, and recent findings about this topic
2. Expert opinions and notable research
3. Practical insights and actionable information
4. Any relevant trends or developments

For each key finding, note where the information comes from.
Be thorough and factual. Include specific numbers and data points where available.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || '';

    // Extract grounding sources from metadata
    const rawSources: WebSource[] = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;

    if (chunks) {
      for (const chunk of chunks) {
        if (chunk.web?.uri) {
          rawSources.push({
            title: chunk.web.title || chunk.web.uri,
            url: chunk.web.uri,
          });
        }
      }
    }

    // Deduplicate by raw URL first
    const seen = new Set<string>();
    const uniqueRaw = rawSources.filter((s) => {
      if (seen.has(s.url)) return false;
      seen.add(s.url);
      return true;
    });

    // Resolve Google redirect URLs to real destinations
    const resolved = await resolveSourceUrls(uniqueRaw);

    // Deduplicate again after resolution (different redirects may point to same URL)
    const seenResolved = new Set<string>();
    const uniqueSources = resolved.filter((s) => {
      if (seenResolved.has(s.url)) return false;
      seenResolved.add(s.url);
      return true;
    });

    console.log(`[WebResearch] Found ${uniqueSources.length} sources for "${keyword}" (resolved from ${uniqueRaw.length} redirect URLs)`);

    return { research: text, sources: uniqueSources };
  } catch (error) {
    console.error('[WebResearch] Error:', error);
    return { research: '', sources: [] };
  }
}

/**
 * Search for relevant images for an article topic.
 * Uses Gemini with Google Search grounding to find image URLs.
 * Returns a list of image URLs with captions.
 */
export interface ImageResult {
  url: string;
  caption: string;
  source: string;
}

export async function searchArticleImages(
  keyword: string,
  sections: string[],
  articleContent?: string,
): Promise<ImageResult[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return [];

  try {
    const ai = new GoogleGenAI({ apiKey });

    // Extract key topics from article content for more targeted image search
    const contentContext = articleContent
      ? `\n\nKey content from the article (use this to find highly relevant images):\n${articleContent.slice(0, 2000)}`
      : '';

    const prompt = `Find relevant images for a blog article about "${keyword}".

The article has these sections: ${sections.join(', ')}${contentContext}

Search for high-quality, freely available images that directly illustrate the specific topics, data, or concepts discussed in the article. Each image must be clearly relevant to a specific section.

Return ONLY a JSON array of image objects (no markdown, no extra text):
[
  {
    "url": "direct URL to the image file (must end in .jpg, .png, .gif, .svg, or .webp, or be a Wikimedia/government image URL)",
    "caption": "Descriptive caption explaining how the image relates to the article",
    "source": "Name of the source website",
    "section": "Which article section this image is most relevant to"
  }
]

Rules:
- Find 3-5 images, each relevant to a DIFFERENT section of the article
- Each image MUST directly relate to the content of its target section — no generic stock imagery
- Prefer infographics, charts, diagrams, scientific figures, and data visualizations
- Only include direct image URLs (not page URLs)
- Prefer open-access sources: Wikimedia Commons, NIH, CDC, NASA, university sites, arXiv figures
- Do NOT include stock photo watermarked images
- Return valid JSON only`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || '';
    const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();

    const images: ImageResult[] = JSON.parse(cleaned);

    // Validate: only keep entries with actual image-like URLs
    const validImages = images.filter(
      (img) =>
        img.url &&
        img.caption &&
        (img.url.match(/\.(jpg|jpeg|png|gif|svg|webp)/i) ||
          img.url.includes('wikimedia') ||
          img.url.includes('commons') ||
          img.url.includes('.gov/') ||
          img.url.includes('arxiv')),
    );

    // Resolve any Google redirect URLs
    const resolved = await Promise.all(
      validImages.map(async (img) => ({
        ...img,
        url: await resolveRedirectUrl(img.url),
      })),
    );

    console.log(`[WebResearch] Found ${resolved.length} images for "${keyword}"`);
    return resolved;
  } catch (error) {
    console.error('[WebResearch] Image search error:', error);
    return [];
  }
}
