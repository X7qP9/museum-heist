/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#070A16',
          900: '#0B1020',
          850: '#111731',
          800: '#161D3B',
          700: '#1F2951',
          600: '#2B3769',
        },
        royal: {
          500: '#6C5CE7',
          400: '#8A7BFF',
          300: '#AF9EFF',
          200: '#D1C6FF',
        },
        gold: {
          600: '#C88A16',
          500: '#F2AE2E',
          400: '#FFC85B',
          300: '#FFDD94',
        },
        mint: {
          500: '#18C08F',
          400: '#34DFAC',
          300: '#7CF0CD',
        },
        candy: {
          pink: '#FF7BB0',
          cyan: '#64E3FF',
          lime: '#B8F75A',
          violet: '#B98CFF',
          orange: '#FFA45B',
        },
      },
      fontFamily: {
        display: ['"Baloo 2"', '"Trebuchet MS"', 'system-ui', 'sans-serif'],
        sans: ['Nunito', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        panel: '0 18px 44px -18px rgba(4, 7, 20, 0.85)',
        'glow-gold': '0 0 0 1px rgba(255,200,91,0.32), 0 16px 40px -16px rgba(242,174,46,0.65)',
        'glow-mint': '0 0 0 1px rgba(52,223,172,0.35), 0 16px 40px -16px rgba(24,192,143,0.7)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.09)',
      },
      backgroundImage: {
        'grid-fade':
          'radial-gradient(circle at 50% 0%, rgba(108,92,231,0.35), transparent 60%), linear-gradient(180deg, rgba(7,10,22,0) 60%, rgba(7,10,22,0.85))',
        'sheen': 'linear-gradient(110deg, transparent 15%, rgba(255,255,255,0.35) 45%, transparent 70%)',
      },
      keyframes: {
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.9)', opacity: '0.75' },
          '70%': { transform: 'scale(1.35)', opacity: '0' },
          '100%': { transform: 'scale(1.35)', opacity: '0' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-180% 0' },
          '100%': { backgroundPosition: '180% 0' },
        },
      },
      animation: {
        'float-slow': 'float-slow 4.5s ease-in-out infinite',
        'pulse-ring': 'pulse-ring 1.6s ease-out infinite',
        shimmer: 'shimmer 2.6s linear infinite',
      },
    },
  },
  plugins: [],
};
