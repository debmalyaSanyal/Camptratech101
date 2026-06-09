/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        panel: "rgba(20, 24, 31, 0.78)",
        ink: "#eef2f8",
        muted: "#9aa4b2",
        accent: "#38bdf8",
        danger: "#fb7185",
        ok: "#34d399"
      },
      boxShadow: {
        glow: "0 0 32px rgba(56, 189, 248, 0.16)"
      }
    }
  },
  plugins: []
};
