export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'], darkMode: 'class',
  theme: { extend: {
    colors: { brand: { DEFAULT: '#0B6E4F', dark: '#085A41', soft: '#E6F2EC', deep: '#0B3B2E' }, amber: { DEFAULT: '#F59E0B' }, ink: '#101828' },
    fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    boxShadow: { card: '0 1px 2px rgba(16,24,40,.04), 0 2px 8px rgba(16,24,40,.04)' },
  } },
};
