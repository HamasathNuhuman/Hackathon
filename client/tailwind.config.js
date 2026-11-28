/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        walnut: {
          DEFAULT: '#6B4226',
          dark: '#52311B',
          light: '#845435',
        },
        oak: {
          DEFAULT: '#C49A6C',
          light: '#D7B792',
          muted: '#B38759',
        },
        cream: {
          DEFAULT: '#F7F1E8',
          soft: '#FBF8F3',
        },
        beige: {
          DEFAULT: '#E8D8C3',
          deep: '#DCC6AA',
        },
        terracotta: {
          DEFAULT: '#B87555',
          dark: '#9B5F43',
          soft: '#F3E3DA',
        },
        espresso: {
          DEFAULT: '#35251C',
          muted: '#61483A',
        },
        clinical: {
          red: '#B91C1C',
          'red-bg': '#FEE2E2',
          'red-border': '#FCA5A5',
          amber: '#B45309',
          'amber-bg': '#FEF3C7',
          'amber-border': '#FCD34D',
          green: '#15803D',
          'green-bg': '#DCFCE7',
          'green-border': '#86EFAC',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        wood: '0 4px 16px -2px rgba(53, 37, 28, 0.08), 0 2px 6px -1px rgba(107, 66, 38, 0.05)',
        'wood-lg': '0 12px 28px -6px rgba(53, 37, 28, 0.12), 0 4px 10px -2px rgba(107, 66, 38, 0.06)',
      },
      borderRadius: {
        card: '1rem',
      },
    },
  },
  plugins: [],
};
