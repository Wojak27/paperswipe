import { ImageResponse } from "@vercel/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const name = searchParams.get("name") || "Journal";
    const type = searchParams.get("type") || "venue";
    const worksCount = searchParams.get("works") || "0";
    const citations = searchParams.get("citations") || "0";

    const displayName =
      name.length > 80 ? name.slice(0, 77) + "..." : name;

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
        {/* Top: Logo */}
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

        {/* Middle: Source info */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <span
            style={{
              fontSize: "22px",
              color: "#8b5cf6",
              backgroundColor: "rgba(139, 92, 246, 0.15)",
              padding: "8px 16px",
              borderRadius: "8px",
              textTransform: "capitalize",
            }}
          >
            {type}
          </span>

          <h1
            style={{
              fontSize: "48px",
              fontWeight: 700,
              color: "#ffffff",
              lineHeight: 1.2,
              margin: 0,
            }}
          >
            {displayName}
          </h1>

          <div style={{ display: "flex", gap: "32px", marginTop: "8px" }}>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <span
                style={{ fontSize: "42px", fontWeight: 700, color: "#8b5cf6" }}
              >
                {worksCount}
              </span>
              <span style={{ fontSize: "20px", color: "#71717a" }}>Papers</span>
            </div>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <span
                style={{ fontSize: "42px", fontWeight: 700, color: "#ec4899" }}
              >
                {citations}
              </span>
              <span style={{ fontSize: "20px", color: "#71717a" }}>
                Citations
              </span>
            </div>
          </div>
        </div>

        {/* Bottom */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            fontSize: "24px",
            color: "#71717a",
          }}
        >
          <span>Browse papers at</span>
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
    console.error("Error generating source OG image:", e);
    return new Response("Failed to generate image", { status: 500 });
  }
}
