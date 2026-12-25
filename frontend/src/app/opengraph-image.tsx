import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "CiteMate — Academic Evidence Verification & Citation Platform";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
          backgroundColor: "#080d1a",
          backgroundImage:
            "radial-gradient(circle at 75% 22%, rgba(26,139,255,0.42), transparent 55%), radial-gradient(circle at 18% 82%, rgba(14,148,200,0.30), transparent 50%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: "#1A8BFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 26,
              fontWeight: 700,
              color: "#fff",
            }}
          >
            C
          </div>
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -0.8 }}>
            CiteMate<span style={{ color: "#60a5fa" }}>.ai</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 960 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.06, letterSpacing: -1.8 }}>
            Verify scientific claims with real PDF evidence.
          </div>
          <div style={{ fontSize: 26, color: "rgba(226,232,240,0.85)", lineHeight: 1.38 }}>
            Exact page quotes, highlighted open-access PDFs, interactive data charts, and verified APA 7 references.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 18,
            fontSize: 19,
            color: "rgba(191,219,254,0.92)",
          }}
        >
          <span>OpenAlex</span>
          <span>·</span>
          <span>MDPI</span>
          <span>·</span>
          <span>UN Stats</span>
          <span>·</span>
          <span>World Bank</span>
          <span>·</span>
          <span>Crossref</span>
          <span>·</span>
          <span>Europe PMC</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
