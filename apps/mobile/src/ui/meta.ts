import type { Ionicons } from '@expo/vector-icons';
import type { Colors } from './theme';
type I = keyof typeof Ionicons.glyphMap;
/** Icon + muted tint for each voucher type, drawn from the ink/brass/claret palette (no rainbow). */
export const typeMeta = (c: Colors): Record<string, { icon: I; tint: string; label: string }> => ({
  SALE: { icon: 'cart', tint: c.tint.ink, label: 'Sale' },
  PURCHASE: { icon: 'basket', tint: c.tint.umber, label: 'Purchase' },
  RECEIPT: { icon: 'arrow-down-circle', tint: c.tint.brass, label: 'Receipt' },
  PAYMENT: { icon: 'arrow-up-circle', tint: c.tint.claret, label: 'Payment' },
  EXPENSE: { icon: 'wallet', tint: c.tint.plum, label: 'Kharcha' },
});
