import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        // LIGHT THEME
        'surface-light': '#FFFFFF',
        'card-light': '#F8FAFC',
        'text-light': '#0F172A',
        // DARK THEME
        'surface-dark': '#121212',
        'card-dark': '#2A2A2A',
        'elevated-dark': '#1E1E1E',
        'text-dark': '#FFFFFF',
        // Shared accents (neutral, no blue-violet gradients)
        brand: {
          DEFAULT: '#0EA5E9',
          dark: '#0284C7',
        },
        positive: '#16A34A',
        negative: '#DC2626',
        warning: '#D97706',
      },
      borderRadius: {
        xl: '0.875rem',
      },
    },
  },
  plugins: [],
};

export default config;
