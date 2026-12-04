import { z } from 'zod';
export const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter valid 10-digit mobile');
export const passwordSchema = z.string().min(8, 'At least 8 characters').max(72).regex(/[A-Za-z]/, 'Add at least one letter').regex(/\d/, 'Add at least one number');
export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name').max(80),
  shopName: z.string().trim().min(2, 'Enter your shop name').max(80),
  phone,
  email: z.string().trim().email('Enter a valid email'),
  password: passwordSchema,
  city: z.string().trim().min(2, 'Enter your city').max(60),
  language: z.enum(['en', 'hi']).default('hi'),
});
export type RegisterInput = z.infer<typeof registerSchema>;
export const paymentSubmitSchema = z.object({
  utr: z.string().trim().regex(/^[A-Za-z0-9]{8,30}$/, 'Invalid UTR'),
  payerName: z.string().trim().min(2).max(80),
  method: z.enum(['UPI', 'CASH', 'BANK']),
  amountPaise: z.number().int().positive(),
});
export const unitSchema = z.enum(['KG', 'QTL', 'PCS', 'BOX', 'BAG', 'DZN', 'CRATE']);
export const voucherTypeSchema = z.enum(['SALE', 'PURCHASE', 'RECEIPT', 'PAYMENT', 'JOURNAL', 'CONTRA', 'EXPENSE']);
export const payModeSchema = z.enum(['CASH', 'BANK', 'CHEQUE', 'UPI', 'NEFT']);
export const saleLineSchema = z.object({
  itemId: z.string(), qty: z.number().positive(), unit: unitSchema,
  ratePaise: z.number().int().nonnegative(),
});
export const searchTerm = (s: string) => s.trim().replace(/\s+/g, ' ');
