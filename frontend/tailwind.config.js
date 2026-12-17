/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#040814",
          900: "#060d1f",
          850: "#08122a",
          800: "#0a1734",
          700: "#0f2148",
        },
        electric: {
          400: "#4d93ff",
          500: "#2e7dff",
          600: "#1f63d6",
        },
        aqua: {
          300: "#67e8f9",
          400: "#22d3ee",
          500: "#06b6d4",
        },
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans Devanagari", "Noto Sans Kannada", "Nirmala UI", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Space Grotesk'", "Inter", "Noto Sans Devanagari", "Noto Sans Kannada", "Nirmala UI", "ui-sans-serif", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 40px rgba(46,125,255,0.25)",
        "glow-cyan": "0 0 32px rgba(34,211,238,0.22)",
        card: "0 20px 60px -20px rgba(2,6,23,0.9)",
      },
      backgroundImage: {
        "grid-fade":
          "radial-gradient(circle at 20% 0%, rgba(46,125,255,0.18), transparent 45%), radial-gradient(circle at 85% 15%, rgba(34,211,238,0.12), transparent 40%)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
      },
      animation: {
        shimmer: "shimmer 1.6s infinite",
        float: "float 7s ease-in-out infinite",
        "pulse-soft": "pulseSoft 2.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
