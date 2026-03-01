import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

/**
 * Generate a blog hero image using Gemini Nano Banana (gemini-2.5-flash-image)
 * and upload to Supabase Storage.
 * Returns the public URL on success, or null on failure (graceful).
 */
export async function generateAndUploadHeroImage(
  imagePrompt: string,
  slug: string,
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('[ImageGenerator] No GEMINI_API_KEY configured, skipping image generation');
    return null;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const fullPrompt = `Generate an image: ${imagePrompt}. Style: abstract, modern illustration. Dark background with vibrant accent colors. No text or words in the image. Suitable as a blog hero image. High quality, professional.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: fullPrompt,
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    });

    // Extract image data from response parts
    let imageBuffer: Buffer | null = null;
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData?.data) {
        imageBuffer = Buffer.from(part.inlineData.data, 'base64');
        break;
      }
    }

    if (!imageBuffer) {
      console.warn('[ImageGenerator] No image data returned from Nano Banana');
      return null;
    }

    // Upload to Supabase Storage
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } },
    );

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

    // Get public URL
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
