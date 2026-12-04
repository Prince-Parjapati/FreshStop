export interface Line { itemName: string; qty: string; unit: string; rate: string; total: string; com: string; del: string }
export const blankLine = (com = ''): Line => ({ itemName: '', qty: '', unit: 'KG', rate: '', total: '', com, del: '' });
/** A party's own default commission (set on the party), as the text the Commission field shows. */
export const partyCommission = (p?: { default_commission_pct?: number | null } | null): string => (p?.default_commission_pct ? String(p.default_commission_pct) : '');
/**
 * A line added with "+ Add item". It starts EMPTY: nothing is copied from the line above (previously the commission % was),
 * except the party's own default commission, which belongs to the party and not to a previous line.
 */
export const nextLine = (party?: { default_commission_pct?: number | null } | null): Line => blankLine(partyCommission(party));
