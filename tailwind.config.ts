import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        afa: {
          bordeaux: "#64283E",
          bordeauxHover: "#4E1F30",
          porcelain: "#F4EEE7",
          card: "#FFFDFB",
          taupe: "#C5B2A7",
          espresso: "#382B29",
          muted: "#6B5A56",
          gold: "#B18B56",
          champagne: "#E4D0AE",
        },
        brand: {
          gold: "#B18B56",
          goldLight: "#E4D0AE",
          goldDark: "#64283E",
          midnight: "#2E141F",
          charcoal: "#382B29",
          ivory: "#F4EEE7",
          surface: "#FFFDFB",
          slate: "#6B5A56",
          techBlue: "#64283E",
        },
        status: {
          success: "#166534",
          warning: "#8A4F0A",
          danger: "#991B1B",
        },
      },
      fontFamily: {
        arabic: ["var(--font-arabic)", "IBM Plex Sans Arabic", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "Plus Jakarta Sans", "var(--font-arabic)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Cormorant Garamond", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
