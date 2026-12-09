/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        clay: {
          bg: "#F5F7F4",
          card: "#FFFFFF",
          inset: "#EEF2F6",
          border: "#E2E8E4"
        },
        brand: {
          primary: "#15803D",
          dark: "#14532D",
          secondary: "#22C55E",
          fg: "#1F2A24",
          muted: "#475569",
          accent: "#EC4899",
          danger: "#DC2626",
          warning: "#D97706"
        }
      }
    }
  },
  plugins: []
};
