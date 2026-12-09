/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        lab: {
          canvas: '#09090b',
          surface: '#111114',
          elevated: '#17171b',
          inset: '#0c0c0f',
          border: 'rgba(255, 255, 255, 0.08)',
          'border-hover': 'rgba(255, 255, 255, 0.15)',
        },
        unlp: {
          primary: '#1e293b',   // Slate 800
          accent: '#3b82f6',    // Cobalt Blue
          academic: '#0f172a',  // Deep Slate
          gold: '#f59e0b',      // Amber
          emerald: '#10b981',   // Pascal Success
          crimson: '#ef4444',   // Memory Leak/Error
          card: '#1e293b',
          border: '#334155'
        }
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'lab-highlight': 'inset 0 1px 0 0 rgba(255, 255, 255, 0.04)',
      },
    },
  },
  plugins: [],
}
