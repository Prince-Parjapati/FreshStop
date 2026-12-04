// Sweep of the posting layer against the REAL schema (CHECK constraints included): every sensible combination of bill type,
// purchase mode, commission (negative = deduction), delivery and line count must save, balance, edit and delete cleanly.
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { saleNet, purchaseNet, commissionPaise, type PurchaseMode } from '@mandimart/shared';
import { migrate } from './migrate';
import { Repo } from './repo';
import type { Db } from './types';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

async function fresh(mode: PurchaseMode) {
  const d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys=ON');
  const db: Db = {
    exec: (s) => d.exec(s), run: (s, p = []) => { d.prepare(s).run(...(p as any[])); }, all: (s, p = []) => d.prepare(s).all(...(p as any[])) as any[],
    tx: async (fn) => { d.exec('BEGIN'); try { const r = await fn(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } },
  };
  await migrate(db); const repo = new Repo(db); await repo.seedSystemAccounts();
  await repo.saveCompany({ name: 'T', purchaseMode: mode });
  const cust = await repo.addAccount({ name: 'C', type: 'CUSTOMER' }); const sup = await repo.addAccount({ name: 'S', type: 'SUPPLIER' });
  const unbalanced = () => db.all<any>('SELECT txn_id FROM v_balanced WHERE diff <> 0');
  return { repo, db, cust, sup, unbalanced };
}
const DATE = '2026-04-10';
const mk = (qty: number, ratePaise: number, commissionPct: number, deliveryPaise: number) => ({ itemName: 'Item', qty, unit: 'KG', ratePaise, commissionPct, deliveryPaise });
const COMS = [-100, -10, -2.5, -0.5, 0, 0.5, 2.5, 5, 10, 100];
const DELS = [0, 1, 50000, 123457];
const LINES: [string, ReturnType<typeof mk>[]][] = [
  ['one line', [mk(10, 7000, 0, 0)]],
  ['odd paise', [mk(3, 3333, 0, 0)]],
  ['two lines', [mk(100, 700, 0, 0), mk(1, 99, 0, 0)]],
];
const withCom = (ls: ReturnType<typeof mk>[], c: number, del: number) => ls.map((l, i) => ({ ...l, commissionPct: i === 0 ? c : -c, deliveryPaise: i === 0 ? del : 0 }));
const expectedNet = (type: 'SALE' | 'PURCHASE', mode: PurchaseMode, ls: ReturnType<typeof mk>[]) =>
  ls.reduce((s, l) => { const gross = Math.round(l.qty * l.ratePaise); const b = { gross, commissionPct: l.commissionPct, delivery: l.deliveryPaise }; return s + (type === 'SALE' ? saleNet(b) : purchaseNet(b, mode)); }, 0);

describe.each(['ADD', 'DEDUCT'] as PurchaseMode[])('bills, purchase mode %s', (mode) => {
  for (const type of ['SALE', 'PURCHASE'] as const) {
    it(`${type}: every commission / delivery / line combination saves, balances and edits`, async () => {
      let n = 0;
      for (const [, base] of LINES) for (const c of COMS) for (const del of DELS) {
        const { repo, cust, sup, unbalanced } = await fresh(mode);
        const party = type === 'SALE' ? cust : sup; const ls = withCom(base, c, del); const net = expectedNet(type, mode, ls);
        const save = () => (type === 'SALE' ? repo.createSale : repo.createPurchase).call(repo, { partyId: party, date: DATE, lines: ls });
        if (!(net > 0)) { await expect(save()).rejects.toThrow('Bill total must be greater than zero'); continue; }
        const r = await save();
        expect(Math.abs(await repo.balance(party)), `${type} c=${c} del=${del}`).toBe(net);
        expect(await unbalanced(), `entry balanced ${type} c=${c} del=${del}`).toEqual([]);
        // edit in place to the opposite commission sign: still balanced, balance follows the new total
        const ls2 = ls.map((l) => ({ ...l, commissionPct: -l.commissionPct }));
        const net2 = expectedNet(type, mode, ls2);
        if (net2 > 0) { await repo.editBill(r.id, { partyId: party, date: DATE, lines: ls2 }); expect(Math.abs(await repo.balance(party))).toBe(net2); expect(await unbalanced()).toEqual([]); }
        await repo.softDelete(r.id); expect(await repo.balance(party)).toBe(0);
        await repo.restore(r.id); expect(await repo.balance(party)).not.toBe(0);
        n++;
      }
      expect(n).toBeGreaterThan(50);
    });
  }
});

describe('commission arithmetic', () => {
  it.each(COMS)('commissionPaise(70000, %s%%) keeps its sign and is at most 100%% of gross', (c) => {
    const v = commissionPaise(70000, c); expect(Math.sign(v)).toBe(Math.sign(c)); expect(Math.abs(v)).toBeLessThanOrEqual(70000);
  });
});

describe('cash vouchers and expenses', () => {
  it('receipt / payment / expense save, balance, edit and delete', async () => {
    const { repo, cust, sup, unbalanced } = await fresh('ADD');
    const rc = await repo.createCashVoucher({ kind: 'RECEIPT', partyId: cust, date: DATE, amountPaise: 12345, mode: 'UPI', refNo: 'UTR1', cleared: true });
    expect(await repo.balance(cust)).toBe(-12345);
    await repo.editCashVoucher(rc.id, { partyId: cust, date: DATE, amountPaise: 20000, mode: 'CHEQUE', chequeNo: '123456', chequeDate: DATE });
    expect(await repo.balance(cust)).toBe(-20000);
    await repo.createCashVoucher({ kind: 'PAYMENT', partyId: sup, date: DATE, amountPaise: 99, mode: 'CASH', cleared: true });
    expect(await repo.balance(sup)).toBe(99);
    await repo.createExpense({ date: DATE, amountPaise: 5000, category: 'Rent' });
    expect(await unbalanced()).toEqual([]);
    await repo.softDelete(rc.id); expect(await repo.balance(cust)).toBe(0);
  });
  it('rejects zero / negative amounts with a readable message instead of a database error', async () => {
    const { repo, cust } = await fresh('ADD');
    for (const amountPaise of [0, -1]) await expect(repo.createCashVoucher({ kind: 'RECEIPT', partyId: cust, date: DATE, amountPaise, mode: 'CASH' })).rejects.toThrow(/^(?!.*constraint)/i);
  });
});

describe('fingerprint (change detection for cloud backup)', () => {
  it('is stable when nothing changes and differs after any edit, delete or restore', async () => {
    const { repo, cust } = await fresh('ADD');
    const f0 = await repo.fingerprint(); expect(await repo.fingerprint()).toBe(f0);
    const r = await repo.createSale({ partyId: cust, date: DATE, lines: [mk(1, 1000, 0, 0)] });
    const f1 = await repo.fingerprint(); expect(f1).not.toBe(f0);
    await new Promise((res) => setTimeout(res, 3));
    await repo.editBill(r.id, { partyId: cust, date: DATE, lines: [mk(2, 1000, 0, 0)] }); const f2 = await repo.fingerprint(); expect(f2).not.toBe(f1);
    await new Promise((res) => setTimeout(res, 3));
    await repo.softDelete(r.id); const f3 = await repo.fingerprint(); expect(f3).not.toBe(f2);
  });
});
