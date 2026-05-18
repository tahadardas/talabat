import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/renderer/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Tahoma", "Arial", "sans-serif"]
      },
      colors: {
        ink: "#172033",
        line: "#d8dee8",
        panel: "#f7f9fc",
        accent: "#2364aa"
      }
    }
  },
  plugins: []
} satisfies Config;
