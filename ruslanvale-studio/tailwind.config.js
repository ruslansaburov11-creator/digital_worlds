/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{html,tsx,ts}'],
  theme: {
    extend: {
      colors: {
        bg: { 0: '#0b0c10', 1: '#111218', 2: '#171923', 3: '#1e2130', 4: '#282c40' },
        line: '#2a2e42',
        accent: { DEFAULT: '#7c5cff', hi: '#9b83ff', dim: '#4b3aa8' },
        ok: '#34d399', warn: '#fbbf24', bad: '#f87171'
      },
      fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', 'Inter', 'Segoe UI', 'sans-serif'] }
    }
  },
  plugins: []
}
