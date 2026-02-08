import { ImageResponse } from "@vercel/og";

export const runtime = "edge";

export async function GET() {
  try {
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
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span style={{ fontSize: "32px", color: "white" }}>📄</span>
          </div>
          <span
            style={{
              fontSize: "36px",
              fontWeight: 700,
              background: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            PaperSwipe
          </span>
        </div>

        {/* Middle: Value proposition */}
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
              fontSize: "56px",
              fontWeight: 700,
              color: "#ffffff",
              lineHeight: 1.2,
              margin: 0,
            }}
          >
            Discover Research Papers with AI
          </h1>

          <p
            style={{
              fontSize: "28px",
              color: "#a1a1aa",
              margin: 0,
              lineHeight: 1.4,
            }}
          >
            474M+ papers from arXiv, bioRxiv & medRxiv
          </p>

          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <span
              style={{
                fontSize: "20px",
                color: "#8b5cf6",
                backgroundColor: "rgba(139, 92, 246, 0.15)",
                padding: "8px 16px",
                borderRadius: "8px",
              }}
            >
              AI Recommendations
            </span>
            <span
              style={{
                fontSize: "20px",
                color: "#ec4899",
                backgroundColor: "rgba(236, 72, 153, 0.15)",
                padding: "8px 16px",
                borderRadius: "8px",
              }}
            >
              Free to Start
            </span>
            <span
              style={{
                fontSize: "20px",
                color: "#8b5cf6",
                backgroundColor: "rgba(139, 92, 246, 0.15)",
                padding: "8px 16px",
                borderRadius: "8px",
              }}
            >
              Swipe to Discover
            </span>
          </div>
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
          <span>Try it free at</span>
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
    console.error("Error generating default OG image:", e);
    return new Response("Failed to generate image", { status: 500 });
  }
}
