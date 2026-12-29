import { ImageResponse } from "next/og";

export const alt = "CLBTrack — Your Canadian Language Test Companion";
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
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#F4F6FB",
          backgroundImage:
            "radial-gradient(circle at 12% 14%, rgba(225, 29, 72, 0.18), transparent 46%), radial-gradient(circle at 88% 16%, rgba(79, 70, 229, 0.18), transparent 48%), radial-gradient(circle at 52% 94%, rgba(56, 189, 248, 0.16), transparent 52%)",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
          padding: "48px",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "rgba(255, 255, 255, 0.86)",
            border: "2px solid rgba(226, 232, 240, 0.9)",
            borderRadius: "36px",
            padding: "52px 64px",
            boxShadow: "0 24px 60px -20px rgba(15, 23, 42, 0.14)",
          }}
        >
          {/* Top Accent Pill */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 20px",
              borderRadius: "999px",
              backgroundColor: "rgba(15, 23, 42, 0.05)",
              border: "1px solid rgba(15, 23, 42, 0.1)",
              color: "#334155",
              fontSize: "18px",
              fontWeight: 700,
              letterSpacing: "0.02em",
            }}
          >
            <span
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "999px",
                backgroundColor: "#E11D48",
                display: "flex",
              }}
            />
            <span>Official-Style Mock Exams & AI CLB Scoring</span>
          </div>

          {/* Center Emblem + Brand Title + Subtitle */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              gap: "18px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "20px",
              }}
            >
              {/* Official CLBTrack Curved-Track Maple Emblem */}
              <svg
                width="86"
                height="86"
                viewBox="0 0 64 64"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M11 54C16.5 40.5 23.8 31.4 30.8 26.8C27.2 34.4 23.4 43.2 21.4 54H11Z"
                  fill="#0F172A"
                />
                <path
                  d="M23.5 54C25.8 44.8 29.2 37.2 32 32.2C30.4 38.8 29 45.8 28.4 54H23.5Z"
                  fill="#0F172A"
                  fillOpacity="0.82"
                />
                <path
                  d="M53 54C47.5 40.5 40.2 31.4 33.2 26.8C36.8 34.4 40.6 43.2 42.6 54H53Z"
                  fill="#E11D48"
                />
                <path
                  d="M40.5 54C38.2 44.8 34.8 37.2 32 32.2C33.6 38.8 35 45.8 35.6 54H40.5Z"
                  fill="#FB7185"
                  fillOpacity="0.9"
                />
                <path
                  d="M32 6L34.3 12.1L38.2 10.6L36.9 15.2L41.8 14.4L39.2 18.4L41.5 20.1L35.4 21.4L35.9 24.1L32.9 22.8V26.4H31.1V22.8L28.1 24.1L28.6 21.4L22.5 20.1L24.8 18.4L22.2 14.4L27.1 15.2L25.8 10.6L29.7 12.1L32 6Z"
                  fill="#E11D48"
                />
              </svg>

              <div
                style={{
                  fontSize: "84px",
                  fontWeight: 900,
                  color: "#0F172A",
                  letterSpacing: "-0.03em",
                  lineHeight: 1,
                  display: "flex",
                }}
              >
                CLBTrack
              </div>
            </div>

            <div
              style={{
                fontSize: "30px",
                fontWeight: 600,
                color: "#475569",
                letterSpacing: "-0.01em",
                display: "flex",
              }}
            >
              Your Canadian Language Test Companion
            </div>
          </div>

          {/* Bottom Exam Pills + Domain */}
          <div
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: "22px",
              borderTop: "1px solid rgba(226, 232, 240, 0.9)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(225, 29, 72, 0.08)",
                  border: "1px solid rgba(225, 29, 72, 0.22)",
                  color: "#9F1239",
                  fontSize: "20px",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: "9px",
                    height: "9px",
                    borderRadius: "999px",
                    backgroundColor: "#E11D48",
                    display: "flex",
                  }}
                />
                <span>CELPIP General</span>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(79, 70, 229, 0.08)",
                  border: "1px solid rgba(79, 70, 229, 0.22)",
                  color: "#3730A3",
                  fontSize: "20px",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: "9px",
                    height: "9px",
                    borderRadius: "999px",
                    backgroundColor: "#4F46E5",
                    display: "flex",
                  }}
                />
                <span>PTE Core</span>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(37, 99, 235, 0.08)",
                  border: "1px solid rgba(37, 99, 235, 0.22)",
                  color: "#1E40AF",
                  fontSize: "20px",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: "9px",
                    height: "9px",
                    borderRadius: "999px",
                    backgroundColor: "#2563EB",
                    display: "flex",
                  }}
                />
                <span>TCF Canada</span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "10px 22px",
                borderRadius: "999px",
                backgroundColor: "#0F172A",
                color: "#FFFFFF",
                fontSize: "20px",
                fontWeight: 700,
                letterSpacing: "0.01em",
              }}
            >
              www.clbtrack.com
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
