import { ImageResponse } from "@vercel/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const title = searchParams.get("title") || "Research Paper";
    const authors = searchParams.get("authors") || "";
    const venue = searchParams.get("venue") || "";
    const year = searchParams.get("year") || "";

    // Truncate title if too long
    const displayTitle =
      title.length > 120 ? title.slice(0, 117) + "..." : title;
    const displayAuthors =
      authors.length > 80 ? authors.slice(0, 77) + "..." : authors;

    return new ImageResponse(
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "space-between",
          backgroundColor: "#0f0f0f",
          backgroundImage:
            "linear-gradient(135deg, #0f0f0f 0%, #1a1a2e 50%, #16213e 100%)",
          padding: "60px",
        }}
      >
        {/* Top: Logo and brand */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "12px",
              background: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span style={{ fontSize: "28px", color: "white" }}>📄</span>
          </div>
          <span
            style={{
              fontSize: "32px",
              fontWeight: 700,
              background: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            PaperSwipe
          </span>
        </div>

        {/* Middle: Paper content */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "24px",
            maxWidth: "90%",
          }}
        >
          <h1
            style={{
              fontSize: "48px",
              fontWeight: 700,
              color: "#ffffff",
              lineHeight: 1.2,
              margin: 0,
            }}
          >
            {displayTitle}
          </h1>

          {displayAuthors && (
            <p
              style={{
                fontSize: "28px",
                color: "#a1a1aa",
                margin: 0,
              }}
            >
              {displayAuthors}
            </p>
          )}

          {(venue || year) && (
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              {venue && (
                <span
                  style={{
                    fontSize: "22px",
                    color: "#8b5cf6",
                    backgroundColor: "rgba(139, 92, 246, 0.15)",
                    padding: "8px 16px",
                    borderRadius: "8px",
                  }}
                >
                  {venue}
                </span>
              )}
              {year && (
                <span
                  style={{
                    fontSize: "22px",
                    color: "#ec4899",
                    backgroundColor: "rgba(236, 72, 153, 0.15)",
                    padding: "8px 16px",
                    borderRadius: "8px",
                  }}
                >
                  {year}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Bottom: CTA */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            fontSize: "24px",
            color: "#71717a",
          }}
        >
          <span>Discover more papers at</span>
          <span style={{ color: "#8b5cf6", fontWeight: 600 }}>
            paperswipe.co
          </span>
        </div>
      </div>,
      {
        width: 1200,
        height: 630,
      },
    );
  } catch (e) {
    console.error("Error generating OG image:", e);
    return new Response("Failed to generate image", { status: 500 });
  }
}
