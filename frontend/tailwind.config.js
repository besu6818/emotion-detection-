/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: 'class',   // toggle via <html class="dark">
  theme: {
    extend: {
      colors: {
        // Semantic surface tokens — map to CSS vars so light/dark just works
        surface: {
          base:    'var(--surface-base)',
          raised:  'var(--surface-raised)',
          overlay: 'var(--surface-overlay)',
          hover:   'var(--surface-hover)',
        },
        border: {
          DEFAULT: 'var(--border)',
          subtle:  'var(--border-subtle)',
        },
        text: {
          primary:   'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted:     'var(--text-muted)',
          faint:     'var(--text-faint)',
        },
        navy: {
          950: '#0b0f1a', 900: '#0d1117', 850: '#0f1520',
          800: '#111827', 750: '#141d2e', 700: '#1a2540',
          600: '#1e2d4a', 500: '#243356',
        },
        accent: {
          blue: '#4f8ef7', purple: '#7c5cfc', green: '#22c55e', cyan: '#06b6d4',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card:    '0 4px 24px 0 rgba(0,0,0,0.4)',
        glow:    '0 0 16px 2px rgba(79,142,247,0.25)',
        'card-light': '0 2px 12px 0 rgba(0,0,0,0.08)',
      },
      transitionProperty: {
        theme: 'background-color, border-color, color, fill, stroke',
      },
    },
  },
  plugins: [],
}
