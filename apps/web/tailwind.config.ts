import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-body)', 'system-ui', 'sans-serif']
      },
      colors: {
        brand: {
          50: '#ecfeff',
          100: '#cffafe',
          200: '#a5f3fc',
          500: '#06b6d4',
          600: '#0891b2',
          700: '#0e7490',
          800: '#155e75',
          900: '#164e63'
        },
        health: {
          50: '#ecfdf5',
          100: '#d1fae5',
          600: '#059669',
          700: '#047857'
        }
      },
      boxShadow: {
        soft: '0 1px 2px rgba(22, 78, 99, 0.05), 0 8px 24px -12px rgba(22, 78, 99, 0.12)',
        elevated: '0 4px 12px rgba(22, 78, 99, 0.06), 0 18px 36px -16px rgba(22, 78, 99, 0.16)'
      }
    }
  },
  plugins: []
};

export default config;
