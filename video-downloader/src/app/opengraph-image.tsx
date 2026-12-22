import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Video Downloader — Unduh Video & Audio MP3";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#ffffff",
          border: "16px solid #4ade80",
          fontFamily: "sans-serif",
          padding: "48px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "88px",
            height: "88px",
            borderRadius: "24px",
            backgroundColor: "#22c55e",
            color: "#ffffff",
            fontSize: "48px",
            fontWeight: 800,
            marginBottom: "28px",
          }}
        >
          ↓
        </div>
        <div
          style={{
            fontSize: "64px",
            fontWeight: 800,
            color: "#0f172a",
            letterSpacing: "-0.03em",
            textAlign: "center",
            marginBottom: "16px",
          }}
        >
          Video Downloader
        </div>
        <div
          style={{
            fontSize: "30px",
            fontWeight: 600,
            color: "#16a34a",
            textAlign: "center",
            marginBottom: "32px",
          }}
        >
          Unduh Video &amp; Audio MP3 Dalam Sekali Klik
        </div>
        <div
          style={{
            display: "flex",
            gap: "16px",
            fontSize: "22px",
            color: "#334155",
          }}
        >
          {["TikTok", "Instagram", "Facebook", "X", "YouTube"].map((name) => (
            <div
              key={name}
              style={{
                border: "2px solid #4ade80",
                borderRadius: "9999px",
                padding: "8px 22px",
                backgroundColor: "#f0fdf4",
                fontWeight: 600,
              }}
            >
              {name}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
