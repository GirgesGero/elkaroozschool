import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // WHY: three themes override these same token names, so Tailwind must
      // reference the variables, never literal hex. A class like
      // `text-brand` follows the active theme; `text-[#7B0017]` cannot and
      // silently breaks theming (that is what layout.tsx used to do).
      colors: {
        canvas: "rgb(var(--rgb-canvas) / <alpha-value>)",
        nav: "rgb(var(--rgb-nav) / <alpha-value>)",
        card: {
          DEFAULT: "rgb(var(--rgb-card) / <alpha-value>)",
          hover: "rgb(var(--rgb-card-hover) / <alpha-value>)",
        },
        raised: "rgb(var(--rgb-card) / <alpha-value>)",
        input: "rgb(var(--rgb-input) / <alpha-value>)",
        line: {
          DEFAULT: "rgb(var(--rgb-line) / <alpha-value>)",
          subtle: "rgb(var(--rgb-line-subtle) / <alpha-value>)",
        },
        content: {
          DEFAULT: "rgb(var(--rgb-text) / <alpha-value>)",
          secondary: "rgb(var(--rgb-text-secondary) / <alpha-value>)",
          muted: "rgb(var(--rgb-text-muted) / <alpha-value>)",
        },
        brand: {
          DEFAULT: "rgb(var(--rgb-brand) / <alpha-value>)",
          hover: "var(--brand-primary-hover)",
          // Text that sits ON the brand fill. Gold is a light colour, so
          // `text-content` on a gold button gives ~2:1 and is unreadable.
          on: "var(--brand-primary-text)",
        },
        gold: {
          DEFAULT: "rgb(var(--rgb-gold) / <alpha-value>)",
          bright: "var(--brand-gold-bright)",
          on: "var(--brand-gold-text)",
        },
        active: {
          bg: "var(--bg-active-tab)",
          fg: "var(--text-active-tab)",
        },
        // Status colours also need channel triplets: a `/NN` modifier (bg-success/20,
        // from-info/20) silently produces NO css against a plain var(). These were
        // plain vars while the surfaces were triplets, so status tints rendered blank.
        success: "rgb(var(--rgb-success) / <alpha-value>)",
        warning: "rgb(var(--rgb-warning) / <alpha-value>)",
        danger: "rgb(var(--rgb-danger) / <alpha-value>)",
        info: "rgb(var(--rgb-info) / <alpha-value>)",
      },
      fontFamily: {
        // Overriding `sans` makes Cairo the app default. Tailwind's stock
        // `font-sans` stack (ui-sans-serif, system-ui, ...) was winning on
        // <body>, so the Arabic face the app imports never rendered.
        sans: ["var(--font-cairo)", "Tajawal", "system-ui", "sans-serif"],
        cairo: ["var(--font-cairo)", "Tajawal", "sans-serif"],
        serif: ["var(--font-editorial)", "Amiri", "Noto Naskh Arabic", "var(--font-cairo)", "serif"],
        editorial: ["var(--font-editorial)", "Amiri", "Noto Naskh Arabic", "var(--font-cairo)", "serif"],
      },
      fontSize: {
        // Zero letter-spacing preserves Arabic cursive letter joining;
        // taller leading prevents stacked marks and descenders from clipping.
        statement: ["2.125rem", { lineHeight: "1.45", letterSpacing: "0" }],
        title: ["1.625rem", { lineHeight: "1.45", letterSpacing: "0" }],
        section: ["1.25rem", { lineHeight: "1.5", letterSpacing: "0" }],
        label: ["0.8125rem", { lineHeight: "1.45", fontWeight: "600" }],
        meta: ["0.75rem", { lineHeight: "1.5", letterSpacing: "0" }],
      },
      borderRadius: {
        // Cards are rectangles. The old UI gave nearly everything 9999px,
        // which flattened hierarchy and read as a generic pill-card kit.
        card: "14px",
        control: "12px",
        sheet: "20px",
      },
      spacing: {
        // 8px rhythm. Tap targets are sized from these, not ad hoc.
        tap: "44px",
        "tap-lg": "48px",
        bar: "56px",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        elevated: "var(--shadow-card-elevated)",
        overlay: "var(--shadow-overlay)",
        gold: "var(--shadow-gold)",
      },
      transitionDuration: {
        // Shared timing tokens. One duration copied everywhere is exactly why
        // transitions feel arbitrary.
        instant: "120ms",
        quick: "180ms",
        smooth: "260ms",
      },
      transitionTimingFunction: {
        standard: "cubic-bezier(0.4, 0, 0.2, 1)",
        entrance: "cubic-bezier(0.16, 1, 0.3, 1)",
        exit: "cubic-bezier(0.4, 0, 1, 1)",
      },
      maxWidth: {
        // Arabic runs long visually; readable measure is tighter than 75ch.
        prose: "68ch",
      },
      minHeight: { tap: "44px" },
      minWidth: { tap: "44px" },
    },
  },
  plugins: [],
};

export default config;
