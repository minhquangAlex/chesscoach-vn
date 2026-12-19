import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        base: "#0b0f17",
        surface: "#131a27",
        elevated: "#1a2335",
        hover: "#212c42",
        chess: {
          green: "#81b64c",
          bright: "#9ad061",
          gold: "#f59e0b",
          blue: "#38bdf8",
          win: "#4ade80",
          loss: "#f87171",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        card: "0 12px 32px rgba(0, 0, 0, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
