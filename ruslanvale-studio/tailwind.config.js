/** @type {import('tailwindcss').Config} */
// All colours resolve to CSS variables defined in src/renderer/styles/tokens.css (single source of truth).
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`
export default {
  content: ['./src/renderer/**/*.{html,tsx,ts}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        elevated: v('elevated'),
        overlay: v('overlay'),
        sunken: v('sunken'),
        border: { DEFAULT: v('border'), strong: v('border-strong') },
        primary: { DEFAULT: v('primary'), hover: v('primary-hover'), soft: v('primary-soft'), deep: v('primary-deep') },
        fg: { DEFAULT: v('fg'), muted: v('fg-muted'), subtle: v('fg-subtle') },
        success: v('success'), warning: v('warning'), danger: v('danger'), info: v('info'),
        track: { video: v('track-video'), voice: v('track-voice'), music: v('track-music'), sfx: v('track-sfx') },
        playhead: v('playhead')
      },
      fontFamily: { sans: ['"Inter Variable"', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'], mono: ['"SF Mono"', 'ui-monospace', 'Menlo', 'monospace'] },
      fontSize: {
        '2xs': ['10px', '14px'], xs: ['11px', '16px'], sm: ['12px', '18px'], base: ['13px', '20px'], md: ['14px', '22px'],
        lg: ['16px', '24px'], xl: ['20px', '28px'], '2xl': ['26px', '34px'], '3xl': ['40px', '46px']
      },
      borderRadius: { sm: 'var(--radius-sm)', DEFAULT: 'var(--radius-md)', md: 'var(--radius-md)', lg: 'var(--radius-lg)', xl: 'var(--radius-xl)' },
      boxShadow: { 1: 'var(--shadow-1)', 2: 'var(--shadow-2)', 3: 'var(--shadow-3)', glow: 'var(--glow)', ring: 'var(--ring)' },
      transitionDuration: { DEFAULT: '140ms' }
    }
  },
  plugins: []
}
