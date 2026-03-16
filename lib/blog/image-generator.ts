import { GoogleGenAI } from '@google/genai';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

function getStorageClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/**
 * Generate an image with Gemini and return the raw buffer.
 */
async function generateImageBuffer(prompt: string): Promise<Buffer | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: prompt,
    config: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData?.data) {
      return Buffer.from(part.inlineData.data, 'base64');
    }
  }
  return null;
}

/**
 * Generate a blog hero image using Gemini Nano Banana (gemini-2.5-flash-image)
 * and upload to Supabase Storage.
 * Returns the public URL on success, or null on failure (graceful).
 */
export async function generateAndUploadHeroImage(
  imagePrompt: string,
  slug: string,
): Promise<string | null> {
  try {
    const fullPrompt = `Generate an image: ${imagePrompt}. Style: abstract, modern illustration. Dark background with vibrant accent colors. No text or words in the image. Suitable as a blog hero image. High quality, professional.`;

    const imageBuffer = await generateImageBuffer(fullPrompt);
    if (!imageBuffer) {
      console.warn('[ImageGenerator] No image data returned');
      return null;
    }

    const supabase = getStorageClient();
    const storagePath = `${slug}/hero.png`;
    const { error: uploadError } = await supabase.storage
      .from('blog-images')
      .upload(storagePath, imageBuffer, {
        contentType: 'image/png',
        upsert: true,
      });

    if (uploadError) {
      console.warn('[ImageGenerator] Upload failed:', uploadError.message);
      return null;
    }

    const { data: urlData } = supabase.storage
      .from('blog-images')
      .getPublicUrl(storagePath);

    console.log(`[ImageGenerator] Hero image uploaded for "${slug}"`);
    return urlData.publicUrl;
  } catch (error) {
    console.warn('[ImageGenerator] Image generation failed (non-blocking):', error);
    return null;
  }
}

export interface SectionImage {
  url: string;
  caption: string;
  section: string;
}

/**
 * Generate AI images for article sections and upload to Supabase Storage.
 * Returns URLs for successfully generated images.
 */
export async function generateSectionImages(
  slug: string,
  keyword: string,
  sections: { heading: string; keyPoints: string[] }[],
): Promise<SectionImage[]> {
  if (!process.env.GEMINI_API_KEY) return [];

  // Pick up to 3 sections to illustrate (skip intro/conclusion-like sections)
  const illustratable = sections.filter(
    (s) => !s.heading.toLowerCase().match(/^(introduction|conclusion|references|summary|getting started)/),
  );
  const selected = illustratable.slice(0, 3);

  const results: SectionImage[] = [];
  const supabase = getStorageClient();

  for (let i = 0; i < selected.length; i++) {
    const section = selected[i];
    try {
      const prompt = `Generate an informative illustration for a blog article section.
Topic: "${keyword}" — Section: "${section.heading}"
Key points: ${section.keyPoints.join('; ')}

Style: clean infographic-style illustration. Light background, modern flat design.
Visualize the concepts, data, or processes described. No text or words in the image.
Professional, suitable for an academic blog. Wide aspect ratio (16:9).`;

      const imageBuffer = await generateImageBuffer(prompt);
      if (!imageBuffer) continue;

      const storagePath = `${slug}/section-${i + 1}.png`;
      const { error: uploadError } = await supabase.storage
        .from('blog-images')
        .upload(storagePath, imageBuffer, {
          contentType: 'image/png',
          upsert: true,
        });

      if (uploadError) {
        console.warn(`[ImageGenerator] Section image ${i + 1} upload failed:`, uploadError.message);
        continue;
      }

      const { data: urlData } = supabase.storage
        .from('blog-images')
        .getPublicUrl(storagePath);

      results.push({
        url: urlData.publicUrl,
        caption: `Illustration: ${section.heading}`,
        section: section.heading,
      });

      console.log(`[ImageGenerator] Section image ${i + 1} uploaded for "${slug}"`);
    } catch (error) {
      console.warn(`[ImageGenerator] Section image ${i + 1} failed:`, error);
    }
  }

  return results;
}
