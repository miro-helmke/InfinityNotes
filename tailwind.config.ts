import type { Config } from 'tailwindcss';

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'rgb(var(--color-background) / <alpha-value>)',
        foreground: 'rgb(var(--color-foreground) / <alpha-value>)',
        muted: 'rgb(var(--color-muted) / <alpha-value>)',
        card: 'rgb(var(--color-card) / <alpha-value>)',
        line: 'rgb(var(--color-line) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        accentSoft: 'rgb(var(--color-accent-soft) / <alpha-value>)',
        success: 'rgb(var(--color-success) / <alpha-value>)',
        warning: 'rgb(var(--color-warning) / <alpha-value>)',
        danger: 'rgb(var(--color-danger) / <alpha-value>)',
      },
      boxShadow: {
        glass: '0 20px 60px rgba(15, 23, 42, 0.14)',
        panel: '0 12px 32px rgba(15, 23, 42, 0.1)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      backgroundImage: {
        'app-glow':
          'radial-gradient(circle at top right, rgba(var(--color-accent), 0.18), transparent 32%), radial-gradient(circle at bottom left, rgba(255, 255, 255, 0.12), transparent 28%)',
      },
      fontFamily: {
        display: ['"Segoe UI Variable Display"', '"SF Pro Display"', 'sans-serif'],
        body: ['"Segoe UI Variable Text"', '"SF Pro Text"', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
