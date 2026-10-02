const { fontFamily } = require("tailwindcss/defaultTheme");

// Kept in sync with src/theme/fontFamilies.ts. Duplicated here because
// tailwind.config.js is loaded as plain CommonJS before any TS compiles.
const FONT = {
  display: "PlusJakartaSans_800ExtraBold",
  headline: "PlusJakartaSans_700Bold",
  title: "PlusJakartaSans_700Bold",
  body: "PlusJakartaSans_400Regular",
  "body-medium": "PlusJakartaSans_500Medium",
  "body-sm": "PlusJakartaSans_400Regular",
  label: "PlusJakartaSans_600SemiBold",
  eyebrow: "PlusJakartaSans_500Medium",
};

/**
 * daisyUI-equivalent semantic tokens, hand-rolled for NativeWind v4.
 *
 * Colours resolve through CSS variables declared in ./global.css so that a
 * single className (`bg-primary`, `text-base-content`, ...) follows the active
 * colour scheme. daisyUI itself is deliberately NOT used: it is a web-only
 * Tailwind plugin and has no NativeWind v4 port.
 *
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  darkMode: "class",
  presets: [require("nativewind/preset")],
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "rgb(var(--color-primary) / <alpha-value>)",
        "primary-content": "rgb(var(--color-primary-content) / <alpha-value>)",
        "primary-container": "rgb(var(--color-primary-container) / <alpha-value>)",
        "primary-container-content":
          "rgb(var(--color-primary-container-content) / <alpha-value>)",

        secondary: "rgb(var(--color-secondary) / <alpha-value>)",
        "secondary-content": "rgb(var(--color-secondary-content) / <alpha-value>)",
        "secondary-container":
          "rgb(var(--color-secondary-container) / <alpha-value>)",
        "secondary-container-content":
          "rgb(var(--color-secondary-container-content) / <alpha-value>)",

        accent: "rgb(var(--color-accent) / <alpha-value>)",
        "accent-content": "rgb(var(--color-accent-content) / <alpha-value>)",
        "accent-container": "rgb(var(--color-accent-container) / <alpha-value>)",
        "accent-container-content":
          "rgb(var(--color-accent-container-content) / <alpha-value>)",

        neutral: "rgb(var(--color-neutral) / <alpha-value>)",
        "neutral-content": "rgb(var(--color-neutral-content) / <alpha-value>)",
        "neutral-container": "rgb(var(--color-neutral-container) / <alpha-value>)",
        "neutral-container-content":
          "rgb(var(--color-neutral-container-content) / <alpha-value>)",

        "base-100": "rgb(var(--color-base-100) / <alpha-value>)",
        "base-200": "rgb(var(--color-base-200) / <alpha-value>)",
        "base-300": "rgb(var(--color-base-300) / <alpha-value>)",
        "base-content": "rgb(var(--color-base-content) / <alpha-value>)",
        muted: "rgb(var(--color-muted) / <alpha-value>)",

        info: "rgb(var(--color-info) / <alpha-value>)",
        "info-content": "rgb(var(--color-info-content) / <alpha-value>)",
        "info-container": "rgb(var(--color-info-container) / <alpha-value>)",
        "info-container-content":
          "rgb(var(--color-info-container-content) / <alpha-value>)",

        success: "rgb(var(--color-success) / <alpha-value>)",
        "success-content": "rgb(var(--color-success-content) / <alpha-value>)",
        "success-container": "rgb(var(--color-success-container) / <alpha-value>)",
        "success-container-content":
          "rgb(var(--color-success-container-content) / <alpha-value>)",

        warning: "rgb(var(--color-warning) / <alpha-value>)",
        "warning-content": "rgb(var(--color-warning-content) / <alpha-value>)",
        "warning-container": "rgb(var(--color-warning-container) / <alpha-value>)",
        "warning-container-content":
          "rgb(var(--color-warning-container-content) / <alpha-value>)",

        error: "rgb(var(--color-error) / <alpha-value>)",
        "error-content": "rgb(var(--color-error-content) / <alpha-value>)",
        "error-container": "rgb(var(--color-error-container) / <alpha-value>)",
        "error-container-content":
          "rgb(var(--color-error-container-content) / <alpha-value>)",
      },
      fontFamily: {
        sans: fontFamily.sans,
        display: [FONT.display],
        headline: [FONT.headline],
        title: [FONT.title],
        body: [FONT.body],
        "body-medium": [FONT["body-medium"]],
        "body-sm": [FONT["body-sm"]],
        label: [FONT.label],
        eyebrow: [FONT.eyebrow],
      },
      // Each size carries its own family so one utility is enough:
      // `text-label` sets face, size, line-height and weight together.
      fontSize: {
        display: ["32px", { lineHeight: "38px", fontWeight: "800", fontFamily: FONT.display }],
        headline: ["24px", { lineHeight: "30px", fontWeight: "700", fontFamily: FONT.headline }],
        title: ["18px", { lineHeight: "24px", fontWeight: "700", fontFamily: FONT.title }],
        body: ["15px", { lineHeight: "22px", fontWeight: "400", fontFamily: FONT.body }],
        "body-medium": ["15px", { lineHeight: "22px", fontWeight: "500", fontFamily: FONT["body-medium"] }],
        "body-sm": ["13px", { lineHeight: "18px", fontWeight: "400", fontFamily: FONT["body-sm"] }],
        label: ["12px", { lineHeight: "16px", fontWeight: "600", fontFamily: FONT.label }],
        eyebrow: ["11px", { lineHeight: "14px", fontWeight: "500", fontFamily: FONT.eyebrow }],
      },
      borderRadius: {
        field: "12px",
        box: "16px",
        badge: "8px",
        sheet: "24px",
      },
      spacing: {
        field: "48px",
        tap: "44px",
      },
    },
  },
  plugins: [],
};
