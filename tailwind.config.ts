import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./client/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        // Preserved basic theme variables for any unmigrated shadcn components
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        foreground: "hsl(var(--foreground))",
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        danger: "hsl(var(--danger))",

        // New Material You Colors from Stitch (Explicit Hex)
        "surface-container-highest": "#e1e3df",
        "on-secondary": "#ffffff",
        "on-primary-fixed": "#002113",
        "secondary-container": "#cbead6",
        "on-error": "#ffffff",
        "on-error-container": "#93000a",
        "primary-container": "#1f6b4a",
        "surface-bright": "#f8faf6",
        "on-primary": "#ffffff",
        "outline-variant": "#bfc9c0",
        "primary-fixed-dim": "#8cd6ad",
        "tertiary-fixed-dim": "#ffb68c",
        "inverse-primary": "#8cd6ad",
        "secondary": "#496454",
        "error": "#ba1a1a",
        "tertiary-fixed": "#ffdbc9",
        "surface-dim": "#d8dbd7",
        "outline": "#6f7972",
        "inverse-on-surface": "#eff1ed",
        "on-primary-container": "#9ee9bf",
        "secondary-fixed-dim": "#b0ceba",
        "surface-container-low": "#f2f4f0",
        "on-secondary-fixed-variant": "#324c3e",
        "secondary-fixed": "#cbead6",
        "surface-tint": "#1f6b4a",
        "on-tertiary": "#ffffff",
        "on-tertiary-container": "#ffcfb5",
        "primary": "#005235",
        "surface-container": "#eceeea",
        "tertiary": "#753401",
        "inverse-surface": "#2e312f",
        "on-secondary-fixed": "#052014",
        "background": "#f8faf6",
        "surface-container-lowest": "#ffffff",
        "tertiary-container": "#934b19",
        "on-primary-fixed-variant": "#005234",
        "surface-variant": "#e1e3df",
        "surface-container-high": "#e7e9e5",
        "on-secondary-container": "#4f6a5a",
        "on-surface-variant": "#3f4942",
        "on-tertiary-fixed-variant": "#753401",
        "surface": "#f8faf6",
        "on-tertiary-fixed": "#321200",
        "primary-fixed": "#a8f3c8",
        "on-background": "#191c1a",
        "on-surface": "#191c1a",
        "error-container": "#ffdad6",

        // RHIM clinical risk tokens
        risk: {
          low:      '#22C55E',
          medium:   '#F59E0B',
          high:     '#EF4444',
          critical: '#DC2626',
        },
      },
      borderRadius: {
        "DEFAULT": "0.25rem",
        "lg": "1rem",
        "xl": "1.5rem",
        "2xl": "2rem",
        "full": "9999px"
      },
      fontFamily: {
        headline: ["Inter", "sans-serif"],
        body: ["Inter", "sans-serif"],
        label: ["Inter", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"]
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        pulse: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: ".5" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        pulse: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/container-queries")],
} satisfies Config;
