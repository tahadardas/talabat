import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/renderer/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Segoe UI Variable Text", "Segoe UI", "Tahoma", "Arial", "sans-serif"]
      },
      colors: {
        ink: "#0f172a",
        line: "#dbe3ef",
        panel: "#f4f7fb",
        accent: "#0b63ce"
      }
    }
  },
  plugins: []
} satisfies Config;
