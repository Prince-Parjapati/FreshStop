// "Red, black & white": same palette as the mobile app (packages/shared/src/theme.ts).
const scale = (a) => Object.fromEntries(['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'].map((k, i) => [k, a[i]]));
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'], darkMode: 'class',
  theme: { extend: {
    colors: {
      brand: { DEFAULT: '#D71920', dark: '#B01218', soft: '#F1F1F3', deep: '#0E0E10' },
      ink: '#0B0B0C', paper: '#F6F6F7',
      // Historical names, new colours: brass = brand red, claret = crimson (errors), umber = rose, plum = maroon, ash = zinc grey.
      brass: scale(['#FFF3F3', '#FDECEC', '#F9C9CC', '#F39AA0', '#EC5D66', '#E0323B', '#D71920', '#B01218', '#8A0E14', '#650B10', '#2A1416']),
      claret: scale(['#FDF0F1', '#FBE9EA', '#F2C3C7', '#E57D86', '#C8434F', '#B02A36', '#9E1520', '#820F19', '#690C14', '#4E090F', '#2E1416']),
      umber: scale(['#FDF2F3', '#FADFE1', '#F3BDC1', '#EC9AA0', '#DD6B74', '#C4414C', '#A5313B', '#862730', '#6A1F26', '#4F171C', '#3A1115']),
      plum: scale(['#FAF1F2', '#F2DFE2', '#E3BFC5', '#D98A95', '#B9606D', '#933F4C', '#6B1F2B', '#561823', '#42121B', '#2F0D14', '#1F080D']),
      ash: scale(['#F4F4F5', '#E8E8EA', '#D0D0D5', '#A1A1AA', '#8A8A93', '#71717A', '#52525B', '#3F3F46', '#2A2A2E', '#1C1C1F', '#111113']),
    },
    fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    boxShadow: { card: '0 1px 2px rgba(0,0,0,.05), 0 4px 14px rgba(0,0,0,.06)' },
  } },
};
