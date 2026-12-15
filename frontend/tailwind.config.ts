import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/context/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: 'rgb(var(--tv-navy) / <alpha-value>)',
          'navy-hover': 'rgb(var(--tv-navy-hover) / <alpha-value>)',
          action: 'rgb(var(--tv-action) / <alpha-value>)',
          'action-hover': 'rgb(var(--tv-action-hover) / <alpha-value>)',
          'action-subtle': 'rgb(var(--tv-action-subtle) / <alpha-value>)',
          gold: 'rgb(var(--tv-gold) / <alpha-value>)',
          'gold-hover': 'rgb(var(--tv-gold-hover) / <alpha-value>)',
          'gold-subtle': 'rgb(var(--tv-gold-subtle) / <alpha-value>)',
          champagne: 'rgb(var(--tv-champagne) / <alpha-value>)',
        },
        forest: {
          950: 'rgb(var(--tv-forest-950) / <alpha-value>)',
          900: 'rgb(var(--tv-forest-900) / <alpha-value>)',
          800: 'rgb(var(--tv-forest-800) / <alpha-value>)',
          700: 'rgb(var(--tv-forest-700) / <alpha-value>)',
          600: 'rgb(var(--tv-forest-600) / <alpha-value>)',
          100: 'rgb(var(--tv-forest-100) / <alpha-value>)',
          50: 'rgb(var(--tv-forest-50) / <alpha-value>)',
        },
        surface: {
          canvas: 'rgb(var(--tv-canvas) / <alpha-value>)',
          card: 'rgb(var(--tv-card) / <alpha-value>)',
          border: 'rgb(var(--tv-border) / <alpha-value>)',
        },
        ink: {
          primary: 'rgb(var(--tv-ink-primary) / <alpha-value>)',
          muted: 'rgb(var(--tv-ink-muted) / <alpha-value>)',
          inverse: 'rgb(var(--tv-ink-inverse) / <alpha-value>)',
        },
      },
      boxShadow: {
        luxury: '0 1px 2px rgba(8, 33, 26, 0.04), 0 8px 24px -4px rgba(8, 33, 26, 0.05)',
        'luxury-hover': '0 2px 6px rgba(8, 33, 26, 0.06), 0 16px 32px -6px rgba(8, 33, 26, 0.09)',
      },
      fontFamily: {
        serif: ['var(--font-playfair)', 'Georgia', 'serif'],
        sans: ['var(--font-outfit)', 'Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
