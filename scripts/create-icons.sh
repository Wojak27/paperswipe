#!/bin/bash

# Simple script to create placeholder PWA icons
# Requires ImageMagick: brew install imagemagick

echo "Creating placeholder PWA icons..."

# Create a simple colored square with text
convert -size 512x512 xc:'#3b82f6' \
  -gravity center \
  -pointsize 200 \
  -fill white \
  -annotate +0+0 'arXiv' \
  public/icon-512.png

convert public/icon-512.png -resize 192x192 public/icon-192.png

echo "Icons created:"
echo "  public/icon-192.png (192x192)"
echo "  public/icon-512.png (512x512)"
echo ""
echo "For production, replace these with your actual logo/icon."
