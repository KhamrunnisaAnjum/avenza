/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        avenza: {
          navy: '#0B1F3A',
          slate: '#12324A',
          teal: '#0D9488',
          emerald: '#059669',
          amber: '#D97706',
          crimson: '#B91C1C',
          surface: '#F7F9FC',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
