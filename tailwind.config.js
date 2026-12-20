/** Design tokens: KVS-inspired institutional palette. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#23272B', soft: '#4A5057', mute: '#6B7280' },
        paper: { DEFAULT: '#FFFFFF', warm: '#FAF8F3' },
        line: { DEFAULT: '#E6E2D8', strong: '#CFC9BA' },
        kvs: { DEFAULT: '#F2B705', deep: '#B88A00', soft: '#FFF4CC' },
        ok: '#2E7D32',
        warn: '#9A6700',
        bad: '#B3261E',
      },
      fontFamily: { sans: ['"Noto Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'] },
      fontSize: {
        xs: ['0.75rem', '1.05rem'], sm: ['0.875rem', '1.35rem'], base: ['1rem', '1.6rem'],
        lg: ['1.125rem', '1.65rem'], xl: ['1.375rem', '1.8rem'], '2xl': ['1.75rem', '2.1rem'],
      },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '10px' },
      boxShadow: { sm: '0 1px 2px rgba(35,39,43,0.06)', md: '0 2px 8px rgba(35,39,43,0.08)' },
      screens: { md: '768px', lg: '1100px' },
    },
  },
  plugins: [],
};
