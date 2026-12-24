import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

// Semantic tokens resolve to CSS variables (RGB channels) defined in app/globals.css for
// light and dark, so one class works in both themes and supports `/alpha` modifiers.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}", "../../packages/shared/src/constants.ts"],
  theme: {
    extend: {
      colors: {
        arena: {
          50: "#F0FDF4",
          100: "#D4EDDA",
          200: "#A8D5B5",
          300: "#6DBF8A",
          400: "#3DA864",
          500: "#1B8A4C",
          600: "#157A3F",
          700: "#0F6033",
          800: "#0A4826",
          900: "#062E18",
          950: "#04210F"
        },
        // Legacy dark-mode surfaces (kept for `dark:` classes that still reference them).
        surface: "#0e1512",
        "surface-card": "#14201a",
        "surface-input": "#101914",
        // Theme-aware semantic tokens.
        canvas: token("bg"),
        card: token("card"),
        inset: token("inset"),
        elevated: token("elevated"),
        fg: token("fg"),
        muted: token("muted"),
        subtle: token("subtle"),
        line: token("line"),
        "line-strong": token("line-strong"),
        accent: token("accent"),
        "accent-soft": token("accent-soft"),
        "accent-soft-fg": token("accent-soft-fg"),
        coin: token("coin"),
        "coin-soft": token("coin-soft"),
        danger: token("danger"),
        "danger-soft": token("danger-soft")
      },
      borderRadius: {
        "4xl": "2rem"
      },
      fontFamily: {
        sans: ["var(--font-nunito)", "Nunito", "sans-serif"]
      },
      boxShadow: {
        soft: "0 16px 40px rgb(15 96 51 / 0.12)"
      },
      spacing: {
        "safe-b": "env(safe-area-inset-bottom)",
        "safe-t": "env(safe-area-inset-top)"
      }
    }
  },
  plugins: [
    // `authed:` / `guest:` variants follow html[data-auth], set before paint by an inline
    // script (auth cookie present) and confirmed by the client shell after hydration.
    plugin(({ addVariant }) => {
      addVariant("authed", 'html[data-auth="1"] &');
      addVariant("guest", 'html:not([data-auth="1"]) &');
      addVariant("sb-collapsed", 'html[data-sidebar="collapsed"] &');
    })
  ]
};

export default config;
