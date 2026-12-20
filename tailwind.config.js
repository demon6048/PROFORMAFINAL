/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,html}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        tech: ['"Exo 2"', 'sans-serif'],
        display: ['Orbitron', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      colors: {
        brand: {
          dark: '#020617',
          corp: '#1e1b4b',
          tech: '#3b82f6',
          light: '#8b5cf6',
          accent: '#06b6d4',
          bg: '#f8fafc'
        }
      }
    }
  },
  plugins: []
};