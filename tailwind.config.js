/** @type {import('tailwindcss').Config} */
// Design direction J — "Living Audit Certificate".
// Cream paper, ink, stamp red, verified green, caution amber. Light only.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // System stacks only — no web-font CDN dependency that can fail offline.
        serif: ['Georgia', '"Iowan Old Style"', '"Palatino Linotype"', '"Times New Roman"', 'serif'],
        sans: ['"Helvetica Neue"', 'Helvetica', 'system-ui', '-apple-system', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', '"SF Mono"', 'Menlo', 'Monaco', '"Courier New"', 'monospace'],
      },
      colors: {
        paper: {
          50: '#FFFDF7', // certificate card
          100: '#F8F3E8', // page light
          200: '#F6F1E7', // page base
          300: '#F1E9D6', // page deep
          400: '#E4DBC6', // wells / tracks
          500: '#D8CFBB', // hairlines
          600: '#C9BFA6', // dotted rules
          700: '#B9AE94', // chip borders
        },
        ink: {
          950: '#10161F',
          900: '#17202B', // primary ink
          700: '#3A4452',
          500: '#46525F',
          400: '#5A6572',
          300: '#6B6252', // warm muted
          200: '#8A7F68',
          100: '#A3977E', // faint warm
        },
        stamp: {
          DEFAULT: '#C73E2C',
          dark: '#9C2B1C',
          soft: 'rgba(199,62,44,0.06)',
        },
        verified: {
          DEFAULT: '#4C7A5B',
          dark: '#38604A',
          soft: 'rgba(76,122,91,0.08)',
        },
        caution: {
          DEFAULT: '#B97A1E',
          bright: '#D98A1F',
          soft: 'rgba(185,122,30,0.09)',
        },
        slateblue: '#35586C',
      },
      boxShadow: {
        hard: '5px 5px 0 rgba(23,32,43,0.9)',
        'hard-sm': '3px 3px 0 rgba(23,32,43,0.9)',
        cert: '7px 7px 0 rgba(23,32,43,0.16)',
        drawer: '8px 8px 0 rgba(23,32,43,0.22)',
      },
      animation: {
        'stamp-in': 'stamp-in 0.5s cubic-bezier(0.2,1.6,0.4,1) both',
        'fade-slide': 'fade-slide 0.35s ease both',
        rise: 'rise 0.6s cubic-bezier(0.16,1,0.3,1) both',
        'pulse-dot': 'pulse-dot 1.6s ease-out infinite',
        'scan-line': 'scan-line 3.4s ease-in-out infinite',
        'drawer-in': 'drawer-in 0.3s cubic-bezier(0.2,0.9,0.3,1) both',
      },
      keyframes: {
        'stamp-in': {
          '0%': { transform: 'rotate(-20deg) scale(2.6)', opacity: '0' },
          '60%': { opacity: '1' },
          '100%': { transform: 'rotate(-7deg) scale(1)', opacity: '1' },
        },
        'fade-slide': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'none' },
        },
        rise: {
          from: { opacity: '0', transform: 'translateY(18px) rotate(0.3deg)' },
          to: { opacity: '1', transform: 'none' },
        },
        'pulse-dot': {
          '0%': { boxShadow: '0 0 0 0 rgba(199,62,44,0.45)' },
          '100%': { boxShadow: '0 0 0 9px rgba(199,62,44,0)' },
        },
        'scan-line': {
          '0%': { top: '-60px' },
          '55%': { top: '100%' },
          '100%': { top: '100%' },
        },
        'drawer-in': {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
    },
  },
  plugins: [],
};
