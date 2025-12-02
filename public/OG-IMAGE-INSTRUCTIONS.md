# OG Image Creation Instructions

## Required Images

You need to create two images for social media sharing:

### 1. og-image.png (1200×630px)
**Purpose:** Facebook, LinkedIn, and default social media sharing
**Dimensions:** 1200px width × 630px height
**Format:** PNG
**File size:** < 1MB recommended

### 2. twitter-image.png (1200×630px)
**Purpose:** Twitter/X card sharing
**Dimensions:** 1200px width × 630px height
**Format:** PNG
**File size:** < 1MB recommended

## Design Recommendations

### Content to Include:
1. **PaperSwipe logo/branding** (top left or center)
2. **Main tagline:** "AI-Powered Research Discovery"
3. **Key features** (3-4 bullet points):
   - Swipe through research papers
   - AI-powered recommendations
   - Save & organize papers
   - Discover hidden gems

4. **App screenshot** (optional but recommended)
   - Show the swipe interface
   - Display a paper card with title/abstract

5. **Color scheme:**
   - Primary: Pink (#ec4899)
   - Secondary: Purple (#8b5cf6)
   - Accent: Blue (#3b82f6)
   - Background: Gradient or clean white

### Tools You Can Use:

1. **Canva** (https://canva.com)
   - Search "Open Graph" or "Twitter Card" templates
   - Customize with your branding

2. **Figma** (https://figma.com)
   - Create frame: 1200×630px
   - Export as PNG

3. **Adobe Photoshop/Illustrator**
   - Professional option
   - More control over design

4. **Online OG Image Generators:**
   - https://og-playground.vercel.app/
   - https://metatags.io/

## Current Status

⚠️ **Placeholder SVG created:** `og-image-placeholder.svg`
- This is a simple SVG placeholder
- Replace with proper PNG files

## Next Steps

1. Create `og-image.png` (1200×630px)
2. Create `twitter-image.png` (1200×630px)
3. Delete `og-image-placeholder.svg`
4. Place both PNG files in `/public/` directory
5. Test with:
   - Facebook Sharing Debugger: https://developers.facebook.com/tools/debug/
   - Twitter Card Validator: https://cards-dev.twitter.com/validator
   - LinkedIn Post Inspector: https://www.linkedin.com/post-inspector/

## Testing

After creating the images, test on:
- https://metatags.io/ (preview all platforms)
- https://www.opengraph.xyz/ (validate)

Make sure images load correctly at:
- https://paperswipe.com/og-image.png
- https://paperswipe.com/twitter-image.png
