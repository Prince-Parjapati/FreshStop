// "Ink & brass on warm paper": same palette as the mobile app (packages/shared/src/theme.ts).
const scale = (a) => Object.fromEntries(['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'].map((k, i) => [k, a[i]]));
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'], darkMode: 'class',
  theme: { extend: {
    colors: {
      brand: { DEFAULT: '#2B2724', dark: '#1C1A18', soft: '#EEEAE3', deep: '#2A2320' },
      ink: '#1C1A18', paper: '#F4F1EC',
      brass: scale(['#FAF5EA', '#F3EBD9', '#E6D6B0', '#D8BE86', '#C9A75E', '#A9873F', '#8A6A2F', '#6F5525', '#54401C', '#3C2E14', '#2E261A']),
      claret: scale(['#F9EEF0', '#F6E8EA', '#EBC9CE', '#E58A94', '#C9606C', '#B24553', '#9A2F3C', '#7F2530', '#651D26', '#4A161C', '#341D21']),
      umber: scale(['#F7F1EC', '#EFE3DA', '#DCC6B3', '#C79A78', '#A87A5A', '#8A5F43', '#6F4E37', '#5A3F2D', '#463124', '#33241A', '#251A12']),
      plum: scale(['#F6EFF4', '#EEE0EA', '#DCC1D2', '#C79AB8', '#A57394', '#86577A', '#5E3A55', '#4D2F46', '#3C2437', '#2B1A28', '#1E121C']),
      ash: scale(['#F2F3F5', '#E7E8EC', '#CDD0D8', '#A9ACB8', '#868A98', '#6C707E', '#585B66', '#464852', '#353740', '#25262D', '#1B1C21']),
    },
    fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    boxShadow: { card: '0 1px 2px rgba(28,26,24,.05), 0 2px 8px rgba(28,26,24,.05)' },
  } },
};
