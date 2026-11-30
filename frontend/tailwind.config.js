/** @type {import('tailwindcss').Config} */
// Colours come from CSS variables in src/index.css (dark default, light via
// <html data-theme="light">), so every page follows the selected theme.
const themed = (name, shades) =>
  Object.fromEntries(shades.map((s) => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`]));
const ALL = [100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        gray: themed("gray", ALL),
        white: "rgb(var(--white) / <alpha-value>)",
        // Single interface accent (links, selection, focus). Named indigo so existing classes follow it.
        indigo: themed("indigo", [200, 300, 400, 500, 600, 700, 800, 900, 950]),
        // Meaning colours: green = BUY/better, red = SELL/worse, amber = HOLD/caution.
        green: themed("green", ALL),
        red: themed("red", ALL),
        amber: themed("amber", ALL),
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
